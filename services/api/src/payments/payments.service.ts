import { randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { OrderStatus, PaymentStatus, RefundStatus, type WechatPrepayResponse } from '@xiyi/contracts';
import { Prisma } from '@prisma/client';
import { ApiError } from '../common/http-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PAYMENT_GATEWAY, type PaymentGateway, type PaymentNotification } from './payment.gateway.js';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  async createPrepay(orderId: string, customerId: string, openid?: string): Promise<WechatPrepayResponse> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, include: { payment: true } });
    if (!order || order.customerId !== customerId) throw new ApiError('ORDER_NOT_FOUND', '订单不存在。', HttpStatus.NOT_FOUND);
    if (order.status !== OrderStatus.PENDING_PAYMENT || order.paymentExpiresAt <= new Date()) {
      throw new ApiError('ORDER_NOT_PAYABLE', '订单已不可支付。', HttpStatus.CONFLICT);
    }
    const payment = await this.prisma.payment.upsert({
      where: { orderId: order.id },
      update: {},
      create: {
        orderId: order.id,
        provider: this.gateway.providerName,
        outTradeNo: order.orderNumber,
        amountCents: order.payableCents,
      },
    });
    await this.prisma.payment.updateMany({
      where: { id: payment.id, status: { in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] } },
      data: { status: PaymentStatus.PROCESSING },
    });
    const prepay = await this.gateway.createPrepay({
      orderId: order.id,
      outTradeNo: payment.outTradeNo,
      amountCents: order.payableCents,
      description: `希夷客栈订单 ${order.orderNumber}`,
      openid,
      expiresAt: order.paymentExpiresAt,
    });
    return { ...prepay, paymentId: payment.id };
  }

  async closeProviderPayment(orderId: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({ where: { orderId } });
    if (!payment || payment.status === PaymentStatus.PAID || payment.status === PaymentStatus.REFUNDED) return;
    await this.gateway.close(payment.outTradeNo);
  }

  async handleNotification(notification: PaymentNotification): Promise<void> {
    if (!notification.success) return;
    const result = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { outTradeNo: notification.outTradeNo },
        include: { order: true },
      });
      if (!payment) throw new ApiError('PAYMENT_NOT_FOUND', '支付单不存在。', HttpStatus.NOT_FOUND);
      if ((notification.amountCents !== undefined && notification.amountCents !== payment.amountCents)
        || (notification.currency !== undefined && notification.currency !== 'CNY')
        || (this.gateway.providerName === 'wechat' && (notification.amountCents === undefined || notification.currency !== 'CNY'))) {
        throw new ApiError('PAYMENT_AMOUNT_MISMATCH', '支付通知金额或币种与订单不一致。', HttpStatus.CONFLICT);
      }
      if (payment.status === PaymentStatus.PAID || payment.status === PaymentStatus.REFUNDED) {
        return { orderId: payment.orderId, autoRefund: false };
      }
      const claimedPayment = await tx.payment.updateMany({
        where: { id: payment.id, status: { in: [PaymentStatus.UNPAID, PaymentStatus.PROCESSING, PaymentStatus.FAILED] } },
        data: {
          status: PaymentStatus.PAID,
          providerTransactionId: notification.providerTransactionId,
          paidAt: new Date(),
          rawNotification: notification.raw as Prisma.InputJsonValue,
        },
      });
      if (claimedPayment.count !== 1) return { orderId: payment.orderId, autoRefund: false };
      const accepted = await tx.order.updateMany({
        where: { id: payment.orderId, status: OrderStatus.PENDING_PAYMENT },
        data: {
          status: OrderStatus.PAID_WAITING_ACCEPTANCE,
          paymentStatus: PaymentStatus.PAID,
          acceptanceExpiresAt: new Date(Date.now() + 5 * 60_000),
        },
      });
      const late = accepted.count === 0
        ? await tx.order.updateMany({
            where: { id: payment.orderId, status: OrderStatus.CLOSED },
            data: { paymentStatus: PaymentStatus.PAID },
          })
        : { count: 0 };
      const latePayment = late.count === 1;
      if (accepted.count === 1 || latePayment) {
        await tx.orderEvent.create({
          data: {
            orderId: payment.orderId,
            type: latePayment ? 'LATE_PAYMENT' : 'PAYMENT_SUCCEEDED',
            title: latePayment ? '订单关闭后收到支付，正在原路退款' : '支付成功，等待门店接单',
          },
        });
      }
      return { orderId: payment.orderId, autoRefund: latePayment };
    });
    if (result.autoRefund) await this.requestRefund(result.orderId, undefined, '订单关闭后支付，自动退款', 'system');
  }

  async requestRefund(
    orderId: string,
    amountCents: number | undefined,
    reason: string,
    actorId: string,
    expectedStatuses?: OrderStatus[],
  ): Promise<{ id: string; status: string }> {
    const prepared = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { payment: true, refunds: true, items: true },
      });
      if (!order?.payment || order.payment.status !== PaymentStatus.PAID) {
        throw new ApiError('ORDER_NOT_REFUNDABLE', '订单尚未支付或已退款。', HttpStatus.CONFLICT);
      }
      if (expectedStatuses && !expectedStatuses.includes(order.status as OrderStatus)) {
        throw new ApiError('ORDER_STATE_CHANGED', '订单状态已变化，退款请求未执行。', HttpStatus.CONFLICT);
      }
      if (order.refunds.some((item) => item.status === RefundStatus.PROCESSING)) {
        throw new ApiError('REFUND_IN_PROGRESS', '该订单已有退款正在处理中。', HttpStatus.CONFLICT);
      }
      const committed = order.refunds
        .filter((item) => item.status === RefundStatus.SUCCEEDED)
        .reduce((sum, item) => sum + item.amountCents, 0);
      const refundable = order.payment.amountCents - committed;
      const amount = amountCents ?? refundable;
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > refundable) {
        throw new ApiError('INVALID_REFUND_AMOUNT', '退款金额超过可退金额。', HttpStatus.BAD_REQUEST, { refundableCents: refundable });
      }
      const fullRefund = committed + amount === order.payment.amountCents;
      const automaticRetryCount = ['system', 'scheduled-job'].includes(actorId)
        ? order.refunds
            .filter((item) => ['system', 'scheduled-job'].includes(item.requestedBy ?? ''))
            .reduce((highest, item) => Math.max(highest, item.retryCount + 1), 0)
        : 0;
      if (automaticRetryCount >= 5) {
        throw new ApiError('AUTOMATIC_REFUND_EXHAUSTED', '自动退款已达到重试上限，等待管理员处理。', HttpStatus.CONFLICT);
      }
      const claimedPayment = await tx.payment.updateMany({
        where: { id: order.payment.id, status: PaymentStatus.PAID },
        data: { status: PaymentStatus.REFUNDING },
      });
      if (claimedPayment.count !== 1) {
        throw new ApiError('REFUND_IN_PROGRESS', '该订单已有退款正在处理中。', HttpStatus.CONFLICT);
      }
      const refund = await tx.refund.create({
        data: {
          orderId,
          outRefundNo: `R${Date.now()}${randomUUID().replaceAll('-', '').slice(0, 10)}`,
          amountCents: amount,
          orderStatusBeforeRefund: order.status,
          reason,
          requestedBy: actorId,
          retryCount: automaticRetryCount,
          status: RefundStatus.PROCESSING,
        },
      });
      if (fullRefund) {
        const claimedOrder = await tx.order.updateMany({
          where: { id: orderId, status: order.status },
          data: { status: OrderStatus.REFUNDING, paymentStatus: PaymentStatus.REFUNDING },
        });
        if (claimedOrder.count !== 1) {
          throw new ApiError('ORDER_STATE_CHANGED', '订单状态已变化，退款请求未执行。', HttpStatus.CONFLICT);
        }
      }
      await tx.orderEvent.create({
        data: { orderId, type: 'REFUND_REQUESTED', title: '退款已提交', detail: `${amount} 分；${reason}`, actorId },
      });
      return { refund, order, fullRefund };
    });

    try {
      const result = await this.gateway.refund({
        outTradeNo: prepared.order.payment!.outTradeNo,
        outRefundNo: prepared.refund.outRefundNo,
        amountCents: prepared.refund.amountCents,
        totalCents: prepared.order.payment!.amountCents,
        reason,
      });
      if (result.state === 'FAILED' || result.state === 'NOT_FOUND') {
        await this.failRefund(prepared.refund.outRefundNo);
        return { id: prepared.refund.id, status: RefundStatus.FAILED };
      }
      await this.prisma.refund.update({
        where: { id: prepared.refund.id },
        data: { providerRefundId: result.providerRefundId },
      });
      if (result.state === 'SUCCEEDED') {
        await this.finalizeRefund(prepared.refund.outRefundNo, result.providerRefundId);
      }
      return {
        id: prepared.refund.id,
        status: result.state === 'SUCCEEDED' ? RefundStatus.SUCCEEDED : RefundStatus.PROCESSING,
      };
    } catch {
      // A timeout does not prove the provider rejected the request. Keep the same
      // outRefundNo PROCESSING; reconciliation will query and safely resubmit if absent.
      return { id: prepared.refund.id, status: RefundStatus.PROCESSING };
    }
  }

  async queryAndApply(outTradeNo: string): Promise<'updated' | 'unchanged'> {
    const result = await this.gateway.query(outTradeNo);
    if (result.state === 'FAILED' || result.state === 'NOT_FOUND') {
      await this.prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({ where: { outTradeNo } });
        if (!payment) return;
        const failed = await tx.payment.updateMany({
          where: { id: payment.id, status: PaymentStatus.PROCESSING },
          data: { status: PaymentStatus.FAILED },
        });
        if (failed.count === 1) {
          await tx.orderEvent.create({
            data: { orderId: payment.orderId, type: 'PAYMENT_CHECK_FAILED', title: '支付未完成，可重新发起支付' },
          });
        }
      });
      return 'updated';
    }
    if (result.state !== 'SUCCESS' || !result.providerTransactionId) return 'unchanged';
    await this.handleNotification({
      outTradeNo,
      providerTransactionId: result.providerTransactionId,
      success: true,
      amountCents: result.amountCents,
      currency: result.currency,
      appId: result.appId,
      merchantId: result.merchantId,
      raw: result.raw,
    });
    return 'updated';
  }

  async handleRefundNotification(notification: {
    outRefundNo: string;
    providerRefundId: string;
    success: boolean;
    amountCents?: number;
  }): Promise<void> {
    if (this.gateway.providerName === 'wechat' && notification.amountCents === undefined) {
      throw new ApiError('REFUND_AMOUNT_MISSING', '微信退款通知缺少金额。', HttpStatus.BAD_REQUEST);
    }
    if (notification.success) {
      await this.finalizeRefund(notification.outRefundNo, notification.providerRefundId, notification.amountCents);
    } else {
      await this.failRefund(notification.outRefundNo);
    }
  }

  async queryAndApplyRefund(outRefundNo: string): Promise<'updated' | 'unchanged'> {
    const result = await this.gateway.queryRefund(outRefundNo);
    if (result.state === 'PROCESSING') return 'unchanged';
    if (result.state === 'NOT_FOUND') return this.resubmitRefund(outRefundNo);
    if (result.state === 'SUCCEEDED') await this.finalizeRefund(outRefundNo, result.providerRefundId);
    else await this.failRefund(outRefundNo);
    return 'updated';
  }

  private async resubmitRefund(outRefundNo: string): Promise<'updated' | 'unchanged'> {
    const refund = await this.prisma.refund.findUnique({
      where: { outRefundNo },
      include: { order: { include: { payment: true } } },
    });
    if (!refund?.order.payment || refund.status !== RefundStatus.PROCESSING) return 'unchanged';
    const result = await this.gateway.refund({
      outTradeNo: refund.order.payment.outTradeNo,
      outRefundNo: refund.outRefundNo,
      amountCents: refund.amountCents,
      totalCents: refund.order.payment.amountCents,
      reason: refund.reason,
    });
    if (result.state === 'SUCCEEDED') {
      await this.finalizeRefund(outRefundNo, result.providerRefundId);
      return 'updated';
    }
    if (result.state === 'FAILED') {
      await this.failRefund(outRefundNo);
      return 'updated';
    }
    if (result.providerRefundId) {
      await this.prisma.refund.update({ where: { id: refund.id }, data: { providerRefundId: result.providerRefundId } });
    }
    return 'unchanged';
  }

  private async finalizeRefund(outRefundNo: string, providerRefundId: string, notifiedAmountCents?: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.findUnique({
        where: { outRefundNo },
        include: { order: { include: { payment: true, refunds: true, items: true } } },
      });
      if (!refund || !refund.order.payment) {
        throw new ApiError('REFUND_NOT_FOUND', '退款单不存在。', HttpStatus.NOT_FOUND);
      }
      if (notifiedAmountCents !== undefined && notifiedAmountCents !== refund.amountCents) {
        throw new ApiError('REFUND_AMOUNT_MISMATCH', '退款通知金额与退款单不一致。', HttpStatus.CONFLICT);
      }
      const claimed = await tx.refund.updateMany({
        where: { id: refund.id, status: RefundStatus.PROCESSING },
        data: { status: RefundStatus.SUCCEEDED, providerRefundId },
      });
      if (claimed.count !== 1) return;
      const succeededBefore = refund.order.refunds
        .filter((item) => item.id !== refund.id && item.status === RefundStatus.SUCCEEDED)
        .reduce((sum, item) => sum + item.amountCents, 0);
      const fullyRefunded = succeededBefore + refund.amountCents >= refund.order.payment.amountCents;
      if (fullyRefunded) {
        await tx.order.update({ where: { id: refund.orderId }, data: { status: OrderStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED } });
        await tx.payment.update({ where: { id: refund.order.payment.id }, data: { status: PaymentStatus.REFUNDED } });
        for (const item of refund.order.items) {
          await tx.dailyInventory.updateMany({
            where: {
              storeId: refund.order.storeId,
              skuId: item.skuId,
              inventoryDate: refund.order.businessDate,
              reservedQuantity: { gte: item.quantity },
            },
            data: {
              remainingQuantity: { increment: item.quantity },
              reservedQuantity: { decrement: item.quantity },
              version: { increment: 1 },
            },
          });
        }
      } else {
        await tx.payment.update({ where: { id: refund.order.payment.id }, data: { status: PaymentStatus.PAID } });
      }
      await tx.orderEvent.create({
        data: { orderId: refund.orderId, type: 'REFUND_SUCCEEDED', title: '退款成功', detail: `${refund.amountCents} 分` },
      });
    });
  }

  private async failRefund(outRefundNo: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.findUnique({
        where: { outRefundNo },
        include: { order: { include: { payment: true } } },
      });
      if (!refund || !refund.order.payment) return;
      const claimed = await tx.refund.updateMany({
        where: { id: refund.id, status: RefundStatus.PROCESSING },
        data: {
          status: RefundStatus.FAILED,
          nextRetryAt: refund.retryCount >= 4
            ? null
            : new Date(Date.now() + Math.min(30, 2 ** refund.retryCount) * 60_000),
          deadLetteredAt: refund.retryCount >= 4 ? new Date() : null,
        },
      });
      if (claimed.count !== 1) return;
      if (refund.order.status === OrderStatus.REFUNDING) {
        await tx.order.update({
          where: { id: refund.orderId },
          data: { status: refund.orderStatusBeforeRefund, paymentStatus: PaymentStatus.PAID },
        });
      }
      await tx.payment.update({ where: { id: refund.order.payment.id }, data: { status: PaymentStatus.PAID } });
      await tx.orderEvent.create({
        data: {
          orderId: refund.orderId,
          type: refund.retryCount >= 4 ? 'REFUND_DEAD_LETTERED' : 'REFUND_FAILED',
          title: refund.retryCount >= 4 ? '自动退款多次失败，已转人工处理' : '退款失败，等待自动重试或人工处理',
        },
      });
    });
  }
}
