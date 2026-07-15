import { createHash, randomInt, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { FulfillmentType, OrderStatus, PaymentStatus, type OrderDetail } from '@xiyi/contracts';
import { Prisma, QuoteStatus } from '@prisma/client';
import { ApiError } from '../common/http-error.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateOrderDto } from './order.dto.js';
import { orderDetailInclude, presentOrder } from './order.presenter.js';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService, private readonly payments: PaymentsService) {}

  async create(customerId: string, idempotencyKey: string, input: CreateOrderDto): Promise<OrderDetail> {
    if (!idempotencyKey || idempotencyKey.length > 128) {
      throw new ApiError('IDEMPOTENCY_KEY_REQUIRED', '创建订单必须提供有效的 Idempotency-Key。', HttpStatus.BAD_REQUEST);
    }
    const scope = `create-order:${customerId}`;
    const requestHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const existing = await this.prisma.idempotencyKey.findUnique({
      where: { scope_key: { scope, key: idempotencyKey } },
    });
    if (existing) return this.resolveExistingIdempotency(existing, requestHash, customerId);
    const quoteState = await this.prisma.quote.findUnique({
      where: { id: input.quoteId },
      select: { status: true, expiresAt: true },
    });
    if (quoteState?.status === QuoteStatus.ACTIVE && quoteState.expiresAt <= new Date()) {
      await this.prisma.quote.updateMany({
        where: { id: input.quoteId, status: QuoteStatus.ACTIVE },
        data: { status: QuoteStatus.EXPIRED },
      });
      throw new ApiError('QUOTE_EXPIRED', '报价已过期，请重新结算。', HttpStatus.CONFLICT);
    }

    try {
      const orderId = await this.prisma.$transaction(async (tx) => {
        const activeCustomer = await tx.customer.updateMany({
          where: { id: customerId, deletedAt: null },
          data: { updatedAt: new Date() },
        });
        if (activeCustomer.count !== 1) {
          throw new ApiError('CUSTOMER_NOT_ACTIVE', '账号已注销或登录状态已失效。', HttpStatus.UNAUTHORIZED);
        }
        await tx.idempotencyKey.create({
          data: { scope, key: idempotencyKey, requestHash, expiresAt: new Date(Date.now() + 24 * 60 * 60_000) },
        });
        const quote = await tx.quote.findUnique({
          where: { id: input.quoteId },
          include: { lines: true, store: true },
        });
        if (!quote || quote.status !== QuoteStatus.ACTIVE) {
          throw new ApiError('QUOTE_NOT_AVAILABLE', '报价不存在或已使用。', HttpStatus.CONFLICT);
        }
        if (quote.expiresAt <= new Date()) {
          throw new ApiError('QUOTE_EXPIRED', '报价已过期，请重新结算。', HttpStatus.CONFLICT);
        }
        if (!quote.store.isOpen || !quote.store.acceptingOrders) {
          throw new ApiError('STORE_CLOSED', '门店当前暂停接单。', HttpStatus.CONFLICT);
        }
        const quotedAddress = quote.addressSnapshot && typeof quote.addressSnapshot === 'object' && !Array.isArray(quote.addressSnapshot)
          ? quote.addressSnapshot as Record<string, unknown>
          : null;
        if (quote.fulfillmentType === FulfillmentType.DELIVERY && !quotedAddress) {
          throw new ApiError('QUOTE_ADDRESS_MISSING', '报价缺少已校验的配送地址，请重新结算。', HttpStatus.CONFLICT);
        }
        const customer = await tx.customer.findUnique({ where: { id: customerId } });
        const deliveryContactName = typeof quotedAddress?.recipientName === 'string' ? quotedAddress.recipientName : undefined;
        const deliveryContactPhone = typeof quotedAddress?.phone === 'string' ? quotedAddress.phone : undefined;
        const contactName = quote.fulfillmentType === FulfillmentType.DELIVERY
          ? deliveryContactName
          : input.contactName;
        const contactPhone = quote.fulfillmentType === FulfillmentType.DELIVERY
          ? deliveryContactPhone
          : input.contactPhone ?? customer?.phone;
        if (!contactName) {
          throw new ApiError('CONTACT_NAME_REQUIRED', '结算前请填写联系人。', HttpStatus.BAD_REQUEST);
        }
        if (!contactPhone) {
          throw new ApiError('PHONE_REQUIRED', '结算前请授权手机号或手工填写联系电话。', HttpStatus.BAD_REQUEST);
        }
        for (const line of quote.lines) {
          const sku = await tx.sku.findUnique({ where: { id: line.skuId } });
          if (!sku?.active) throw new ApiError('PRODUCT_UNAVAILABLE', `${line.name} 已下架。`, HttpStatus.CONFLICT);
          const inventory = await tx.dailyInventory.upsert({
            where: {
              storeId_skuId_inventoryDate: {
                storeId: quote.storeId,
                skuId: line.skuId,
                inventoryDate: quote.businessDate,
              },
            },
            update: {},
            create: {
              storeId: quote.storeId,
              skuId: line.skuId,
              inventoryDate: quote.businessDate,
              totalQuantity: sku.stockQuantity,
              remainingQuantity: sku.stockQuantity,
            },
          });
          const reserved = await tx.dailyInventory.updateMany({
            where: { id: inventory.id, remainingQuantity: { gte: line.quantity } },
            data: {
              remainingQuantity: { decrement: line.quantity },
              reservedQuantity: { increment: line.quantity },
              version: { increment: 1 },
            },
          });
          if (reserved.count !== 1) {
            throw new ApiError('INSUFFICIENT_STOCK', `${line.name} 库存已变化，请重新结算。`, HttpStatus.CONFLICT, {
              productId: line.productId,
            });
          }
        }
        const now = new Date();
        const order = await tx.order.create({
          data: {
            orderNumber: this.createOrderNumber(now),
            storeId: quote.storeId,
            customerId,
            quoteId: quote.id,
            fulfillmentType: quote.fulfillmentType,
            businessDate: quote.businessDate,
            contactName,
            contactPhone,
            addressSnapshot: quote.fulfillmentType === FulfillmentType.DELIVERY
              ? quote.addressSnapshot as Prisma.InputJsonValue
              : Prisma.JsonNull,
            utensilRequired: input.utensilRequired,
            note: input.note,
            itemSubtotalCents: quote.itemSubtotalCents,
            packagingFeeCents: quote.packagingFeeCents,
            deliveryFeeCents: quote.deliveryFeeCents,
            discountCents: quote.discountCents,
            payableCents: quote.payableCents,
            pickupCode: quote.fulfillmentType === FulfillmentType.PICKUP
              ? randomInt(100000, 1_000_000).toString()
              : null,
            expectedAt: new Date(now.getTime() + quote.store.estimatedMinutes * 60_000),
            paymentExpiresAt: new Date(now.getTime() + 10 * 60_000),
            items: {
              create: quote.lines.map((line) => ({
                productId: line.productId,
                skuId: line.skuId,
                name: line.name,
                imageUrl: line.imageUrl,
                unitPriceCents: line.unitPriceCents,
                quantity: line.quantity,
                subtotalCents: line.subtotalCents,
              })),
            },
            fulfillment: { create: { type: quote.fulfillmentType } },
            events: { create: { type: 'ORDER_CREATED', title: '订单已创建，等待支付' } },
          },
        });
        await tx.quote.update({ where: { id: quote.id }, data: { status: QuoteStatus.CONSUMED, consumedAt: now } });
        await tx.idempotencyKey.update({
          where: { scope_key: { scope, key: idempotencyKey } },
          data: { orderId: order.id },
        });
        return order.id;
      }, { maxWait: 5_000, timeout: 15_000 });
      return this.getDetail(orderId, customerId);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        const raced = await this.prisma.idempotencyKey.findUnique({ where: { scope_key: { scope, key: idempotencyKey } } });
        if (raced) return this.resolveExistingIdempotency(raced, requestHash, customerId);
      }
      throw error;
    }
  }

  async getDetail(orderId: string, customerId: string): Promise<OrderDetail> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId },
      include: orderDetailInclude,
    });
    if (!order) throw new ApiError('ORDER_NOT_FOUND', '订单不存在。', HttpStatus.NOT_FOUND);
    return presentOrder(order);
  }

  async list(
    customerId: string,
    page = 1,
    pageSize = 20,
  ): Promise<{ items: OrderDetail[]; total: number; page: number; pageSize: number }> {
    const where = { customerId };
    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderDetailInclude,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);
    return { items: orders.map(presentOrder), total, page, pageSize };
  }

  async cancel(orderId: string, customerId: string): Promise<OrderDetail> {
    const current = await this.prisma.order.findFirst({ where: { id: orderId, customerId } });
    if (!current) throw new ApiError('ORDER_NOT_FOUND', '订单不存在。', HttpStatus.NOT_FOUND);
    if (current.status === OrderStatus.PAID_WAITING_ACCEPTANCE) {
      const refund = await this.payments.requestRefund(
        orderId,
        undefined,
        '顾客在接单前取消',
        customerId,
        [OrderStatus.PAID_WAITING_ACCEPTANCE],
      );
      if (refund.status === 'FAILED') {
        throw new ApiError('REFUND_FAILED', '退款未被支付渠道接受，请联系客服或稍后重试。', HttpStatus.BAD_GATEWAY);
      }
      return this.getDetail(orderId, customerId);
    }
    if (current.status !== OrderStatus.PENDING_PAYMENT) {
      throw new ApiError('ORDER_NOT_CANCELLABLE', '当前订单状态不可取消。', HttpStatus.CONFLICT);
    }
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, customerId, status: OrderStatus.PENDING_PAYMENT },
        include: { items: true },
      });
      if (!order) throw new ApiError('ORDER_STATE_CHANGED', '订单状态已变化。', HttpStatus.CONFLICT);
      const closed = await tx.order.updateMany({
        where: { id: orderId, customerId, status: OrderStatus.PENDING_PAYMENT },
        data: { status: OrderStatus.CLOSED, paymentStatus: PaymentStatus.UNPAID, closedReason: 'CUSTOMER_CANCELLED' },
      });
      if (closed.count !== 1) throw new ApiError('ORDER_STATE_CHANGED', '订单状态已变化。', HttpStatus.CONFLICT);
      await this.releaseInventory(tx, order.storeId, order.businessDate, order.items);
      await tx.orderEvent.create({ data: { orderId, type: 'ORDER_CANCELLED', title: '订单已取消', actorId: customerId } });
    });
    return this.getDetail(orderId, customerId);
  }

  private async resolveExistingIdempotency(
    existing: { requestHash: string; orderId: string | null },
    requestHash: string,
    customerId: string,
  ): Promise<OrderDetail> {
    if (existing.requestHash !== requestHash) {
      throw new ApiError('IDEMPOTENCY_KEY_REUSED', '同一 Idempotency-Key 不能用于不同请求。', HttpStatus.CONFLICT);
    }
    if (!existing.orderId) {
      throw new ApiError('REQUEST_IN_PROGRESS', '相同请求正在处理中，请稍后重试。', HttpStatus.CONFLICT);
    }
    return this.getDetail(existing.orderId, customerId);
  }

  private async releaseInventory(
    tx: Prisma.TransactionClient,
    storeId: string,
    inventoryDate: Date,
    items: Array<{ skuId: string; quantity: number }>,
  ): Promise<void> {
    for (const item of items) {
      await tx.dailyInventory.updateMany({
        where: { storeId, skuId: item.skuId, inventoryDate, reservedQuantity: { gte: item.quantity } },
        data: {
          remainingQuantity: { increment: item.quantity },
          reservedQuantity: { decrement: item.quantity },
          version: { increment: 1 },
        },
      });
    }
  }

  private createOrderNumber(now: Date): string {
    const stamp = now.toISOString().replaceAll(/[-:TZ.]/g, '').slice(0, 14);
    return `XY${stamp}${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`;
  }
}
