import { Injectable } from '@nestjs/common';
import { OrderStatus, PaymentStatus } from '@xiyi/contracts';
import { Prisma } from '@prisma/client';
import { PaymentsService } from '../payments/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WechatOperationsService } from '../wechat-operations/wechat-operations.service.js';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly wechatOperations: WechatOperationsService,
  ) {}

  processWechatOperations() {
    return this.wechatOperations.processPending();
  }

  requeueWechatOperation(operationId: string) {
    return this.wechatOperations.requeueDeadLetter(operationId);
  }

  async closeExpiredOrders(): Promise<{ inspected: number; closed: number }> {
    const expired = await this.prisma.order.findMany({
      where: { status: OrderStatus.PENDING_PAYMENT, paymentExpiresAt: { lte: new Date() } },
      include: { items: true },
      take: 100,
      orderBy: { paymentExpiresAt: 'asc' },
    });
    let closed = 0;
    for (const order of expired) {
      try {
        await this.payments.closeProviderPayment(order.id);
      } catch {
        continue;
      }
      const didClose = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.order.updateMany({
          where: { id: order.id, status: OrderStatus.PENDING_PAYMENT },
          data: { status: OrderStatus.CLOSED, closedReason: 'PAYMENT_TIMEOUT' },
        });
        if (!updated.count) return false;
        await this.releaseInventory(tx, order.storeId, order.businessDate, order.items);
        await tx.orderEvent.create({ data: { orderId: order.id, type: 'PAYMENT_TIMEOUT', title: '支付超时，订单已关闭' } });
        return true;
      });
      if (didClose) closed += 1;
    }
    return { inspected: expired.length, closed };
  }

  async expireUnacceptedOrders(): Promise<{ inspected: number; refunded: number; failed: number }> {
    const orders = await this.prisma.order.findMany({
      where: { status: OrderStatus.PAID_WAITING_ACCEPTANCE, acceptanceExpiresAt: { lte: new Date() } },
      take: 100,
      orderBy: { acceptanceExpiresAt: 'asc' },
    });
    let refunded = 0;
    let failed = 0;
    for (const order of orders) {
      try {
        await this.payments.requestRefund(
          order.id,
          undefined,
          '门店超时未接单，自动退款',
          'scheduled-job',
          [OrderStatus.PAID_WAITING_ACCEPTANCE],
        );
        refunded += 1;
      } catch {
        failed += 1;
      }
    }
    return { inspected: orders.length, refunded, failed };
  }

  async reconcilePayments(): Promise<{
    inspectedPayments: number;
    updatedPayments: number;
    inspectedRefunds: number;
    updatedRefunds: number;
    retriedAutomaticRefunds: number;
    failed: number;
  }> {
    const payments = await this.prisma.payment.findMany({
      where: {
        status: PaymentStatus.PROCESSING,
        order: { status: { in: [OrderStatus.PENDING_PAYMENT, OrderStatus.CLOSED] } },
      },
      take: 100,
      orderBy: { updatedAt: 'asc' },
    });
    let updatedPayments = 0;
    let failed = 0;
    for (const payment of payments) {
      try {
        if (await this.payments.queryAndApply(payment.outTradeNo) === 'updated') updatedPayments += 1;
      } catch {
        failed += 1;
      }
    }
    const refunds = await this.prisma.refund.findMany({
      where: { status: 'PROCESSING' },
      take: 100,
      orderBy: { updatedAt: 'asc' },
    });
    let updatedRefunds = 0;
    for (const refund of refunds) {
      try {
        if (await this.payments.queryAndApplyRefund(refund.outRefundNo) === 'updated') updatedRefunds += 1;
      } catch {
        failed += 1;
      }
    }
    const failedAutomaticRefunds = await this.prisma.refund.findMany({
      where: {
        status: 'FAILED',
        requestedBy: { in: ['system', 'scheduled-job'] },
        deadLetteredAt: null,
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: new Date() } }],
        order: { paymentStatus: PaymentStatus.PAID },
      },
      select: { orderId: true },
      take: 100,
      orderBy: { updatedAt: 'asc' },
    });
    let retriedAutomaticRefunds = 0;
    for (const orderId of new Set(failedAutomaticRefunds.map((item) => item.orderId))) {
      try {
        await this.payments.requestRefund(orderId, undefined, '自动退款失败重试', 'scheduled-job');
        retriedAutomaticRefunds += 1;
      } catch {
        failed += 1;
      }
    }
    return {
      inspectedPayments: payments.length,
      updatedPayments,
      inspectedRefunds: refunds.length,
      updatedRefunds,
      retriedAutomaticRefunds,
      failed,
    };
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
}
