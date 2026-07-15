import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  FulfillmentType,
  PaymentStatus,
  WechatOperationKind,
  WechatOperationStatus,
  type Order,
  type OrderEvent,
  type OrderItem,
  type Payment,
  type Store,
  type Customer,
} from '@prisma/client';
import {
  parseWechatSubscriptionTemplates,
  type WechatSubscriptionTemplates,
} from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WechatOperationError, WechatPlatformClient } from './wechat-platform.client.js';

const JOB_BATCH_SIZE = 100;
const PROCESSING_LEASE_MS = 5 * 60_000;

type OperationOrder = Order & {
  customer: Customer | null;
  payment: Payment | null;
  items: OrderItem[];
  store: Store;
};

type OperationWithContext = {
  id: string;
  kind: WechatOperationKind;
  attempts: number;
  order: OperationOrder;
  orderEvent: OrderEvent | null;
};

export interface WechatOperationJobResult {
  discoveredSubscriptionMessages: number;
  discoveredShippingRecords: number;
  recovered: number;
  inspected: number;
  sent: number;
  retried: number;
  deadLettered: number;
  deadLetterBacklog: number;
  mockCompleted: number;
}

@Injectable()
export class WechatOperationsService {
  private readonly logger = new Logger(WechatOperationsService.name);
  private readonly templates: WechatSubscriptionTemplates;
  private readonly provider: 'mock' | 'wechat';
  private readonly subscriptionEnabled: boolean;
  private readonly shippingEnabled: boolean;
  private readonly maxAttempts: number;
  private readonly baseDelaySeconds: number;
  private readonly businessTimeZone: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: WechatPlatformClient,
    private readonly config: ConfigService,
  ) {
    this.templates = parseWechatSubscriptionTemplates(config.get<string>('WECHAT_SUBSCRIPTION_TEMPLATES_JSON'));
    this.provider = config.get<'mock' | 'wechat'>('WECHAT_OPERATIONS_PROVIDER', 'mock');
    this.subscriptionEnabled = config.get<boolean>('WECHAT_SUBSCRIPTION_ENABLED', false);
    this.shippingEnabled = config.get<boolean>('WECHAT_SHIPPING_INFO_ENABLED', false);
    this.maxAttempts = config.get<number>('WECHAT_OPERATION_MAX_ATTEMPTS', 6);
    this.baseDelaySeconds = config.get<number>('WECHAT_OPERATION_BASE_DELAY_SECONDS', 30);
    this.businessTimeZone = config.get<string>('BUSINESS_TIME_ZONE', 'Asia/Shanghai');
  }

  publicSubscriptionConfig(): { enabled: boolean; templateIds: string[] } {
    if (!this.subscriptionEnabled || this.provider !== 'wechat') return { enabled: false, templateIds: [] };
    const templateIds = [...new Set(Object.values(this.templates)
      .filter((template) => template.requestAtCheckout)
      .map((template) => template.templateId))];
    return { enabled: templateIds.length > 0, templateIds };
  }

  async requeueDeadLetter(operationId: string): Promise<{ requeued: boolean }> {
    const updated = await this.prisma.wechatOperation.updateMany({
      where: { id: operationId, status: WechatOperationStatus.DEAD_LETTER },
      data: {
        status: WechatOperationStatus.PENDING,
        attempts: 0,
        nextRetryAt: new Date(),
        lockedAt: null,
        lastErrorCode: null,
        deadLetteredAt: null,
      },
    });
    return { requeued: updated.count === 1 };
  }

  async processPending(): Promise<WechatOperationJobResult> {
    const leases = await this.recoverExpiredLeases();
    const discoveredSubscriptionMessages = this.subscriptionEnabled
      ? await this.discoverSubscriptionMessages()
      : 0;
    const discoveredShippingRecords = this.shippingEnabled
      ? await this.discoverShippingRecords()
      : 0;
    const enabledKinds = [
      ...(this.subscriptionEnabled ? [WechatOperationKind.SUBSCRIPTION_MESSAGE] : []),
      ...(this.shippingEnabled ? [WechatOperationKind.SHIPPING_INFO] : []),
    ];
    const result: WechatOperationJobResult = {
      discoveredSubscriptionMessages,
      discoveredShippingRecords,
      recovered: leases.recovered,
      inspected: 0,
      sent: 0,
      retried: 0,
      deadLettered: leases.deadLettered,
      deadLetterBacklog: 0,
      mockCompleted: 0,
    };
    if (enabledKinds.length === 0) {
      result.deadLetterBacklog = await this.prisma.wechatOperation.count({
        where: { status: WechatOperationStatus.DEAD_LETTER },
      });
      return result;
    }

    const due = await this.prisma.wechatOperation.findMany({
      where: {
        status: WechatOperationStatus.PENDING,
        nextRetryAt: { lte: new Date() },
        kind: { in: enabledKinds },
      },
      select: { id: true },
      take: JOB_BATCH_SIZE,
      orderBy: [{ nextRetryAt: 'asc' }, { createdAt: 'asc' }],
    });

    for (const candidate of due) {
      const operation = await this.claim(candidate.id);
      if (!operation) continue;
      result.inspected += 1;
      try {
        if (this.provider === 'mock') {
          await this.markSent(operation.id);
          result.sent += 1;
          result.mockCompleted += 1;
          continue;
        }
        await this.execute(operation);
        await this.markSent(operation.id);
        result.sent += 1;
      } catch (error) {
        const errorCode = this.safeErrorCode(error);
        const deadLettered = operation.attempts >= this.maxAttempts;
        await this.markFailed(operation, errorCode, deadLettered);
        if (deadLettered) result.deadLettered += 1;
        else result.retried += 1;
        // Operation id and kind are safe operational identifiers. Never log
        // the fetched order/customer payload or the underlying error message.
        this.logger.warn(JSON.stringify({ operationId: operation.id, kind: operation.kind, errorCode, deadLettered }));
      }
    }
    result.deadLetterBacklog = await this.prisma.wechatOperation.count({
      where: { status: WechatOperationStatus.DEAD_LETTER, kind: { in: enabledKinds } },
    });
    return result;
  }

  private async discoverSubscriptionMessages(): Promise<number> {
    const eventTypes = Object.keys(this.templates);
    if (eventTypes.length === 0) return 0;
    const events = await this.prisma.orderEvent.findMany({
      where: {
        type: { in: eventTypes },
        wechatOperations: { none: { kind: WechatOperationKind.SUBSCRIPTION_MESSAGE } },
      },
      select: { id: true, orderId: true },
      take: JOB_BATCH_SIZE,
      orderBy: { createdAt: 'asc' },
    });
    if (events.length === 0) return 0;
    const created = await this.prisma.wechatOperation.createMany({
      data: events.map((event) => ({
        orderId: event.orderId,
        orderEventId: event.id,
        kind: WechatOperationKind.SUBSCRIPTION_MESSAGE,
        dedupeKey: `subscription:${event.id}`,
      })),
      skipDuplicates: true,
    });
    return created.count;
  }

  private async discoverShippingRecords(): Promise<number> {
    const dispatchEvents = await this.prisma.orderEvent.findMany({
      where: {
        type: 'ADMIN_DISPATCH',
        order: {
          fulfillmentType: FulfillmentType.DELIVERY,
          payment: { is: { status: PaymentStatus.PAID } },
        },
        wechatOperations: { none: { kind: WechatOperationKind.SHIPPING_INFO } },
      },
      select: { id: true, orderId: true },
      take: JOB_BATCH_SIZE,
      orderBy: { createdAt: 'asc' },
    });
    if (dispatchEvents.length === 0) return 0;
    const created = await this.prisma.wechatOperation.createMany({
      data: dispatchEvents.map((event) => ({
        orderId: event.orderId,
        orderEventId: event.id,
        kind: WechatOperationKind.SHIPPING_INFO,
        dedupeKey: `shipping:${event.id}`,
      })),
      skipDuplicates: true,
    });
    return created.count;
  }

  private async claim(operationId: string): Promise<OperationWithContext | null> {
    const claimed = await this.prisma.wechatOperation.updateMany({
      where: {
        id: operationId,
        status: WechatOperationStatus.PENDING,
        nextRetryAt: { lte: new Date() },
      },
      data: {
        status: WechatOperationStatus.PROCESSING,
        attempts: { increment: 1 },
        lockedAt: new Date(),
      },
    });
    if (claimed.count !== 1) return null;
    return this.prisma.wechatOperation.findUnique({
      where: { id: operationId },
      select: {
        id: true,
        kind: true,
        attempts: true,
        orderEvent: true,
        order: {
          include: {
            customer: true,
            payment: true,
            items: true,
            store: true,
          },
        },
      },
    });
  }

  private async execute(operation: OperationWithContext): Promise<void> {
    if (operation.kind === WechatOperationKind.SUBSCRIPTION_MESSAGE) {
      await this.sendSubscription(operation);
      return;
    }
    await this.uploadShipping(operation);
  }

  private async sendSubscription(operation: OperationWithContext): Promise<void> {
    const event = operation.orderEvent;
    if (!event) throw new WechatOperationError('EVENT_NOT_FOUND');
    const template = this.templates[event.type];
    if (!template) throw new WechatOperationError('TEMPLATE_NOT_CONFIGURED');
    const recipientOpenId = operation.order.customer?.wechatOpenId;
    if (!recipientOpenId) throw new WechatOperationError('RECIPIENT_NOT_AVAILABLE');
    const context = this.templateContext(operation.order, event);
    const data = Object.fromEntries(Object.entries(template.fields).map(([fieldName, mapping]) => {
      if (typeof mapping === 'string') return [fieldName, { value: context[mapping] ?? '' }];
      if ('literal' in mapping) return [fieldName, { value: mapping.literal }];
      return [fieldName, { value: context[mapping.source] || mapping.fallback || '' }];
    }));
    await this.client.sendSubscriptionMessage({
      recipientOpenId,
      templateId: template.templateId,
      page: template.page ? this.renderPage(template.page, operation.order) : undefined,
      miniprogramState: template.miniprogramState,
      language: template.language,
      data,
    });
  }

  private async uploadShipping(operation: OperationWithContext): Promise<void> {
    const { order } = operation;
    if (order.fulfillmentType !== FulfillmentType.DELIVERY) {
      throw new WechatOperationError('NOT_DELIVERY_ORDER');
    }
    if (!order.payment) throw new WechatOperationError('PAYMENT_NOT_AVAILABLE');
    if (order.payment.provider !== 'wechat') throw new WechatOperationError('PAYMENT_PROVIDER_NOT_WECHAT');
    const payerOpenId = order.customer?.wechatOpenId;
    if (!payerOpenId) throw new WechatOperationError('RECIPIENT_NOT_AVAILABLE');
    const merchantId = this.config.get<string>('WECHAT_MCH_ID');
    if (!merchantId) throw new WechatOperationError('MERCHANT_NOT_CONFIGURED');
    const itemDescription = this.truncate(
      order.items.map((item) => `${item.name}×${item.quantity}`).join('；'),
      120,
    );
    await this.client.uploadLocalDelivery({
      providerTransactionId: order.payment.providerTransactionId,
      outTradeNo: order.payment.outTradeNo,
      merchantId,
      payerOpenId,
      itemDescription,
      uploadedAt: operation.orderEvent?.createdAt ?? order.updatedAt,
    });
  }

  private templateContext(order: OperationOrder, event: OrderEvent): Record<string, string> {
    return {
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      eventTitle: event.title,
      eventDetail: event.detail ?? '',
      expectedAt: order.expectedAt ? this.formatDateTime(order.expectedAt) : '',
      createdAt: this.formatDateTime(order.createdAt),
      pickupCode: order.pickupCode ?? '',
      payableYuan: (order.payableCents / 100).toFixed(2),
      fulfillmentType: order.fulfillmentType,
      storeName: order.store.name,
    };
  }

  private renderPage(page: string, order: OperationOrder): string {
    return page
      .replaceAll('{{orderId}}', encodeURIComponent(order.id))
      .replaceAll('{{orderNumber}}', encodeURIComponent(order.orderNumber));
  }

  private formatDateTime(value: Date): string {
    const parts = new Intl.DateTimeFormat('zh-CN', {
      timeZone: this.businessTimeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(value);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}`;
  }

  private async markSent(operationId: string): Promise<void> {
    await this.prisma.wechatOperation.updateMany({
      where: { id: operationId, status: WechatOperationStatus.PROCESSING },
      data: {
        status: WechatOperationStatus.SENT,
        sentAt: new Date(),
        lockedAt: null,
        lastErrorCode: null,
      },
    });
  }

  private async markFailed(
    operation: OperationWithContext,
    errorCode: string,
    deadLettered: boolean,
  ): Promise<void> {
    await this.prisma.wechatOperation.updateMany({
      where: { id: operation.id, status: WechatOperationStatus.PROCESSING },
      data: deadLettered
        ? {
            status: WechatOperationStatus.DEAD_LETTER,
            lockedAt: null,
            lastErrorCode: errorCode,
            deadLetteredAt: new Date(),
          }
        : {
            status: WechatOperationStatus.PENDING,
            lockedAt: null,
            lastErrorCode: errorCode,
            nextRetryAt: new Date(Date.now() + this.retryDelayMs(operation.attempts)),
          },
    });
  }

  private async recoverExpiredLeases(): Promise<{ recovered: number; deadLettered: number }> {
    const expired = await this.prisma.wechatOperation.findMany({
      where: {
        status: WechatOperationStatus.PROCESSING,
        lockedAt: { lte: new Date(Date.now() - PROCESSING_LEASE_MS) },
      },
      select: { id: true, attempts: true },
      take: JOB_BATCH_SIZE,
      orderBy: { lockedAt: 'asc' },
    });
    let recovered = 0;
    let deadLettered = 0;
    for (const operation of expired) {
      const exhausted = operation.attempts >= this.maxAttempts;
      const updated = await this.prisma.wechatOperation.updateMany({
        where: { id: operation.id, status: WechatOperationStatus.PROCESSING },
        data: exhausted
          ? {
              status: WechatOperationStatus.DEAD_LETTER,
              lockedAt: null,
              lastErrorCode: 'LEASE_EXPIRED',
              deadLetteredAt: new Date(),
            }
          : {
              status: WechatOperationStatus.PENDING,
              lockedAt: null,
              lastErrorCode: 'LEASE_EXPIRED',
              nextRetryAt: new Date(),
            },
      });
      if (updated.count === 1) {
        if (exhausted) deadLettered += 1;
        else recovered += 1;
      }
    }
    return { recovered, deadLettered };
  }

  private retryDelayMs(attempts: number): number {
    const exponent = Math.max(0, attempts - 1);
    return Math.min(3_600, this.baseDelaySeconds * (2 ** exponent)) * 1_000;
  }

  private safeErrorCode(error: unknown): string {
    if (error instanceof WechatOperationError) return this.truncate(error.code, 80);
    return 'UNEXPECTED_ERROR';
  }

  private truncate(value: string, maxLength: number): string {
    return Array.from(value).slice(0, maxLength).join('');
  }
}
