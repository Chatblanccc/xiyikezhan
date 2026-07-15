import { FulfillmentType, PaymentStatus, WechatOperationKind, WechatOperationStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { WechatOperationsService } from './wechat-operations.service.js';
import { WechatOperationError } from './wechat-platform.client.js';

function config(values: Record<string, unknown>) {
  return {
    get: vi.fn((key: string, fallback?: unknown) => key in values ? values[key] : fallback),
  };
}

function operation(kind: WechatOperationKind, attempts = 1) {
  return {
    id: 'operation-1',
    kind,
    attempts,
    orderEvent: {
      id: 'event-1',
      orderId: 'order-1',
      type: kind === WechatOperationKind.SHIPPING_INFO ? 'ADMIN_DISPATCH' : 'PAYMENT_SUCCEEDED',
      title: '支付成功，等待门店接单',
      detail: null,
      actorId: null,
      createdAt: new Date('2026-07-15T02:00:00.000Z'),
    },
    order: {
      id: 'order-1',
      orderNumber: 'XY202607150001',
      storeId: 'store-1',
      customerId: 'customer-1',
      quoteId: 'quote-1',
      status: 'PAID_WAITING_ACCEPTANCE',
      paymentStatus: PaymentStatus.PAID,
      fulfillmentType: FulfillmentType.DELIVERY,
      businessDate: new Date('2026-07-15T00:00:00.000Z'),
      contactName: '不应进入消息载荷',
      contactPhone: '13900000000',
      addressSnapshot: null,
      utensilRequired: false,
      note: '',
      itemSubtotalCents: 3600,
      packagingFeeCents: 0,
      deliveryFeeCents: 0,
      discountCents: 0,
      payableCents: 3600,
      pickupCode: null,
      expectedAt: new Date('2026-07-15T03:00:00.000Z'),
      paymentExpiresAt: new Date('2026-07-15T02:10:00.000Z'),
      acceptanceExpiresAt: new Date('2026-07-15T02:05:00.000Z'),
      closedReason: null,
      createdAt: new Date('2026-07-15T01:55:00.000Z'),
      updatedAt: new Date('2026-07-15T02:00:00.000Z'),
      customer: {
        id: 'customer-1',
        wechatOpenId: 'openid-secret',
        nickname: null,
        phone: '13900000000',
        tokenVersion: 0,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      payment: {
        id: 'payment-1',
        orderId: 'order-1',
        provider: 'wechat',
        outTradeNo: 'XY-PAY-1',
        providerTransactionId: '420000000001',
        status: PaymentStatus.PAID,
        amountCents: 3600,
        paidAt: new Date(),
        rawNotification: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      items: [
        {
          id: 'item-1', orderId: 'order-1', productId: 'product-1', skuId: 'sku-1',
          name: '山野时蔬包', imageUrl: '', unitPriceCents: 1800, quantity: 2, subtotalCents: 3600,
        },
      ],
      store: {
        id: 'store-1', name: '希夷客栈', slogan: '', addressText: '', contactPhone: '', businessHours: '',
        isOpen: true, acceptingOrders: true, estimatedMinutes: 35, deliveryFeeCents: 0,
        packagingFeeCents: 0, freeDeliveryThresholdCents: null, promotionThresholdCents: null,
        promotionDiscountCents: 0, createdAt: new Date(), updatedAt: new Date(),
      },
    },
  };
}

function prismaForDueOperation(dueOperation: ReturnType<typeof operation>) {
  return {
    orderEvent: { findMany: vi.fn().mockResolvedValue([]) },
    wechatOperation: {
      findMany: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: dueOperation.id }]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUnique: vi.fn().mockResolvedValue(dueOperation),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
      count: vi.fn().mockResolvedValue(0),
    },
  };
}

describe('WechatOperationsService', () => {
  it('creates one durable, deduplicated send operation from a configured order event', async () => {
    const prisma = {
      orderEvent: {
        findMany: vi.fn().mockResolvedValue([{ id: 'event-1', orderId: 'order-1' }]),
      },
      wechatOperation: {
        findMany: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([]),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        updateMany: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
    };
    const service = new WechatOperationsService(
      prisma as never,
      {} as never,
      config({
        WECHAT_OPERATIONS_PROVIDER: 'mock',
        WECHAT_SUBSCRIPTION_ENABLED: true,
        WECHAT_SUBSCRIPTION_TEMPLATES_JSON: JSON.stringify({
          PAYMENT_SUCCEEDED: {
            templateId: 'real-id',
            requestAtCheckout: true,
            fields: { phrase1: 'eventTitle' },
          },
        }),
      }) as never,
    );

    await expect(service.processPending()).resolves.toMatchObject({ discoveredSubscriptionMessages: 1 });
    expect(prisma.wechatOperation.createMany).toHaveBeenCalledWith({
      data: [{
        orderId: 'order-1',
        orderEventId: 'event-1',
        kind: WechatOperationKind.SUBSCRIPTION_MESSAGE,
        dedupeKey: 'subscription:event-1',
      }],
      skipDuplicates: true,
    });
  });

  it('maps configured subscription fields without copying order PII', async () => {
    const dueOperation = operation(WechatOperationKind.SUBSCRIPTION_MESSAGE);
    const prisma = prismaForDueOperation(dueOperation);
    const client = { sendSubscriptionMessage: vi.fn(), uploadLocalDelivery: vi.fn() };
    const service = new WechatOperationsService(
      prisma as never,
      client as never,
      config({
        WECHAT_OPERATIONS_PROVIDER: 'wechat',
        WECHAT_SUBSCRIPTION_ENABLED: true,
        WECHAT_SUBSCRIPTION_TEMPLATES_JSON: JSON.stringify({
          PAYMENT_SUCCEEDED: {
            templateId: 'real-template-from-console',
            requestAtCheckout: true,
            page: 'pages/order-detail/index?id={{orderId}}',
            fields: {
              character_string1: 'orderNumber',
              phrase2: 'eventTitle',
              time3: 'expectedAt',
            },
          },
        }),
        BUSINESS_TIME_ZONE: 'Asia/Shanghai',
      }) as never,
    );

    expect(service.publicSubscriptionConfig()).toEqual({
      enabled: true,
      templateIds: ['real-template-from-console'],
    });
    await expect(service.processPending()).resolves.toMatchObject({ inspected: 1, sent: 1 });
    const request = client.sendSubscriptionMessage.mock.calls[0]?.[0];
    expect(request).toMatchObject({
      recipientOpenId: 'openid-secret',
      templateId: 'real-template-from-console',
      page: 'pages/order-detail/index?id=order-1',
      data: {
        character_string1: { value: 'XY202607150001' },
        phrase2: { value: '支付成功，等待门店接单' },
        time3: { value: '2026-07-15 11:00' },
      },
    });
    expect(JSON.stringify(request)).not.toContain('13900000000');
  });

  it('uses transaction id and same-city shipping through the dedicated client', async () => {
    const dueOperation = operation(WechatOperationKind.SHIPPING_INFO);
    const prisma = prismaForDueOperation(dueOperation);
    const client = { sendSubscriptionMessage: vi.fn(), uploadLocalDelivery: vi.fn() };
    const service = new WechatOperationsService(
      prisma as never,
      client as never,
      config({
        WECHAT_OPERATIONS_PROVIDER: 'wechat',
        WECHAT_SHIPPING_INFO_ENABLED: true,
        WECHAT_MCH_ID: 'merchant-1',
      }) as never,
    );

    await expect(service.processPending()).resolves.toMatchObject({ inspected: 1, sent: 1 });
    expect(client.uploadLocalDelivery).toHaveBeenCalledWith(expect.objectContaining({
      providerTransactionId: '420000000001',
      outTradeNo: 'XY-PAY-1',
      merchantId: 'merchant-1',
      payerOpenId: 'openid-secret',
      itemDescription: '山野时蔬包×2',
    }));
  });

  it('persists a sanitized dead-letter error after the configured maximum attempts', async () => {
    const dueOperation = operation(WechatOperationKind.SUBSCRIPTION_MESSAGE, 2);
    const prisma = prismaForDueOperation(dueOperation);
    const client = {
      sendSubscriptionMessage: vi.fn().mockRejectedValue(new WechatOperationError('WECHAT_43101')),
      uploadLocalDelivery: vi.fn(),
    };
    const service = new WechatOperationsService(
      prisma as never,
      client as never,
      config({
        WECHAT_OPERATIONS_PROVIDER: 'wechat',
        WECHAT_SUBSCRIPTION_ENABLED: true,
        WECHAT_OPERATION_MAX_ATTEMPTS: 2,
        WECHAT_SUBSCRIPTION_TEMPLATES_JSON: JSON.stringify({
          PAYMENT_SUCCEEDED: { templateId: 'real-id', fields: { phrase1: 'eventTitle' } },
        }),
      }) as never,
    );

    await expect(service.processPending()).resolves.toMatchObject({ deadLettered: 1, retried: 0 });
    expect(prisma.wechatOperation.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: WechatOperationStatus.DEAD_LETTER,
        lastErrorCode: 'WECHAT_43101',
        deadLetteredAt: expect.any(Date),
      }),
    }));
  });

  it('completes enabled operations as a safe no-op under the development mock provider', async () => {
    const dueOperation = operation(WechatOperationKind.SHIPPING_INFO);
    const prisma = prismaForDueOperation(dueOperation);
    const client = { sendSubscriptionMessage: vi.fn(), uploadLocalDelivery: vi.fn() };
    const service = new WechatOperationsService(
      prisma as never,
      client as never,
      config({ WECHAT_OPERATIONS_PROVIDER: 'mock', WECHAT_SHIPPING_INFO_ENABLED: true }) as never,
    );

    await expect(service.processPending()).resolves.toMatchObject({ sent: 1, mockCompleted: 1 });
    expect(service.publicSubscriptionConfig()).toEqual({ enabled: false, templateIds: [] });
    expect(client.uploadLocalDelivery).not.toHaveBeenCalled();
  });

  it('allows an authenticated internal job to requeue one dead letter without changing its identity', async () => {
    const prisma = { wechatOperation: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) } };
    const service = new WechatOperationsService(
      prisma as never,
      {} as never,
      config({ WECHAT_OPERATIONS_PROVIDER: 'mock' }) as never,
    );
    await expect(service.requeueDeadLetter('operation-1')).resolves.toEqual({ requeued: true });
    expect(prisma.wechatOperation.updateMany).toHaveBeenCalledWith({
      where: { id: 'operation-1', status: WechatOperationStatus.DEAD_LETTER },
      data: expect.objectContaining({
        status: WechatOperationStatus.PENDING,
        attempts: 0,
        deadLetteredAt: null,
      }),
    });
  });
});
