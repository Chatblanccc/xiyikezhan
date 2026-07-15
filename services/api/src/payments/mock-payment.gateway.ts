import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { WechatPrepayResponse } from '@xiyi/contracts';
import { ApiError } from '../common/http-error.js';
import type {
  CreatePrepayInput,
  PaymentGateway,
  PaymentNotification,
  QueryPaymentResult,
  RefundNotification,
  RefundInput,
  RefundResult,
} from './payment.gateway.js';

@Injectable()
export class MockPaymentGateway implements PaymentGateway {
  readonly providerName = 'mock' as const;

  constructor(private readonly config: ConfigService) {}

  async createPrepay(input: CreatePrepayInput): Promise<WechatPrepayResponse> {
    const timeStamp = Math.floor(Date.now() / 1000).toString();
    const nonceStr = randomBytes(16).toString('hex');
    const packageValue = `prepay_id=mock_${input.outTradeNo}`;
    const secret = this.config.get<string>('MOCK_PAYMENT_NOTIFY_TOKEN') ?? 'development-only';
    return {
      paymentId: input.orderId,
      timeStamp,
      nonceStr,
      package: packageValue,
      signType: 'RSA',
      paySign: createHmac('sha256', secret).update(`${timeStamp}\n${nonceStr}\n${packageValue}`).digest('base64'),
      mock: true,
    };
  }

  async parseNotification(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<PaymentNotification> {
    const expected = this.config.get<string>('MOCK_PAYMENT_NOTIFY_TOKEN');
    const actual = headers['x-mock-payment-token'];
    if (!expected || actual !== expected) {
      throw new ApiError('INVALID_PAYMENT_NOTIFICATION', '模拟支付通知鉴权失败。', HttpStatus.UNAUTHORIZED);
    }
    const body = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
    if (typeof body.outTradeNo !== 'string') {
      throw new ApiError('INVALID_PAYMENT_NOTIFICATION', '缺少 outTradeNo。', HttpStatus.BAD_REQUEST);
    }
    return {
      outTradeNo: body.outTradeNo,
      providerTransactionId: typeof body.transactionId === 'string' ? body.transactionId : `mock_${randomUUID()}`,
      success: body.success !== false,
      amountCents: typeof body.amountCents === 'number' ? body.amountCents : undefined,
      currency: typeof body.currency === 'string' ? body.currency : undefined,
      raw: body,
    };
  }

  async query(outTradeNo: string): Promise<QueryPaymentResult> {
    return { state: 'PENDING', raw: { outTradeNo, mock: true } };
  }

  async close(_outTradeNo: string): Promise<void> {}

  async refund(input: RefundInput): Promise<RefundResult> {
    return { providerRefundId: `mock_refund_${input.outRefundNo}`, state: 'SUCCEEDED' };
  }

  async parseRefundNotification(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<RefundNotification> {
    const expected = this.config.get<string>('MOCK_PAYMENT_NOTIFY_TOKEN');
    if (!expected || headers['x-mock-payment-token'] !== expected) {
      throw new ApiError('INVALID_REFUND_NOTIFICATION', '模拟退款通知鉴权失败。', HttpStatus.UNAUTHORIZED);
    }
    const body = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
    if (typeof body.outRefundNo !== 'string') {
      throw new ApiError('INVALID_REFUND_NOTIFICATION', '缺少 outRefundNo。', HttpStatus.BAD_REQUEST);
    }
    return {
      outRefundNo: body.outRefundNo,
      providerRefundId: typeof body.refundId === 'string' ? body.refundId : `mock_refund_${body.outRefundNo}`,
      success: body.success !== false,
      amountCents: typeof body.amountCents === 'number' ? body.amountCents : undefined,
      raw: body,
    };
  }

  async queryRefund(outRefundNo: string): Promise<RefundResult> {
    return { providerRefundId: `mock_refund_${outRefundNo}`, state: 'SUCCEEDED' };
  }
}
