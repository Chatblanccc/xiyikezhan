import type { WechatPrepayResponse } from '@xiyi/contracts';

export interface CreatePrepayInput {
  orderId: string;
  outTradeNo: string;
  amountCents: number;
  description: string;
  openid?: string;
  expiresAt: Date;
}

export interface PaymentNotification {
  outTradeNo: string;
  providerTransactionId: string;
  success: boolean;
  amountCents?: number;
  currency?: string;
  appId?: string;
  merchantId?: string;
  raw: Record<string, unknown>;
}

export interface RefundInput {
  outTradeNo: string;
  outRefundNo: string;
  amountCents: number;
  totalCents: number;
  reason: string;
}

export interface RefundResult {
  providerRefundId: string;
  state: 'SUCCEEDED' | 'PROCESSING' | 'FAILED' | 'NOT_FOUND';
}

export interface RefundNotification {
  outRefundNo: string;
  providerRefundId: string;
  success: boolean;
  amountCents?: number;
  raw: Record<string, unknown>;
}

export interface QueryPaymentResult {
  providerTransactionId?: string;
  amountCents?: number;
  currency?: string;
  appId?: string;
  merchantId?: string;
  state: 'SUCCESS' | 'PENDING' | 'FAILED' | 'NOT_FOUND';
  raw: Record<string, unknown>;
}

export interface PaymentGateway {
  readonly providerName: 'mock' | 'wechat';
  createPrepay(input: CreatePrepayInput): Promise<WechatPrepayResponse>;
  parseNotification(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): Promise<PaymentNotification>;
  query(outTradeNo: string): Promise<QueryPaymentResult>;
  close(outTradeNo: string): Promise<void>;
  refund(input: RefundInput): Promise<RefundResult>;
  parseRefundNotification(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): Promise<RefundNotification>;
  queryRefund(outRefundNo: string): Promise<RefundResult>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
