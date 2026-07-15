import {
  createDecipheriv,
  createSign,
  createVerify,
  randomBytes,
} from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { WechatPrepayResponse } from '@xiyi/contracts';
import { ApiError } from '../common/http-error.js';
import type {
  CreatePrepayInput,
  PaymentGateway,
  PaymentNotification,
  QueryPaymentResult,
  RefundInput,
  RefundNotification,
  RefundResult,
} from './payment.gateway.js';

interface WechatEncryptedResource {
  algorithm: string;
  ciphertext: string;
  associated_data: string;
  nonce: string;
}

@Injectable()
export class WechatPaymentGateway implements PaymentGateway {
  readonly providerName = 'wechat' as const;
  private readonly apiBase = 'https://api.mch.weixin.qq.com';

  constructor(private readonly config: ConfigService) {}

  async createPrepay(input: CreatePrepayInput): Promise<WechatPrepayResponse> {
    if (!input.openid) {
      throw new ApiError('WECHAT_OPENID_REQUIRED', '微信支付需要用户 openid。', HttpStatus.BAD_REQUEST);
    }
    const body = {
      appid: this.required('WECHAT_APP_ID'),
      mchid: this.required('WECHAT_MCH_ID'),
      description: input.description.slice(0, 127),
      out_trade_no: input.outTradeNo,
      notify_url: this.required('WECHAT_NOTIFY_URL'),
      time_expire: input.expiresAt.toISOString(),
      amount: { total: input.amountCents, currency: 'CNY' },
      payer: { openid: input.openid },
    };
    const result = await this.request<{ prepay_id: string }>('POST', '/v3/pay/transactions/jsapi', body);
    const timeStamp = Math.floor(Date.now() / 1000).toString();
    const nonceStr = randomBytes(16).toString('hex');
    const packageValue = `prepay_id=${result.prepay_id}`;
    const message = `${this.required('WECHAT_APP_ID')}\n${timeStamp}\n${nonceStr}\n${packageValue}\n`;
    return {
      paymentId: input.orderId,
      timeStamp,
      nonceStr,
      package: packageValue,
      signType: 'RSA',
      paySign: this.sign(message),
      mock: false,
    };
  }

  async parseNotification(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<PaymentNotification> {
    const resource = this.verifyAndDecrypt(rawBody, headers);
    const amount = resource.amount as Record<string, unknown> | undefined;
    if (resource.appid !== this.required('WECHAT_APP_ID') || resource.mchid !== this.required('WECHAT_MCH_ID')) {
      throw new ApiError('PAYMENT_IDENTITY_MISMATCH', '微信支付通知的应用或商户不匹配。', HttpStatus.UNAUTHORIZED);
    }
    return {
      outTradeNo: String(resource.out_trade_no ?? ''),
      providerTransactionId: String(resource.transaction_id ?? ''),
      success: resource.trade_state === 'SUCCESS',
      amountCents: typeof amount?.total === 'number' ? amount.total : undefined,
      currency: typeof amount?.currency === 'string' ? amount.currency : undefined,
      appId: String(resource.appid ?? ''),
      merchantId: String(resource.mchid ?? ''),
      raw: resource,
    };
  }

  async query(outTradeNo: string): Promise<QueryPaymentResult> {
    try {
      const query = `?mchid=${encodeURIComponent(this.required('WECHAT_MCH_ID'))}`;
      const result = await this.request<Record<string, unknown>>(
        'GET',
        `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}${query}`,
      );
      const tradeState = result.trade_state;
      const amount = result.amount as Record<string, unknown> | undefined;
      if (result.appid !== this.required('WECHAT_APP_ID') || result.mchid !== this.required('WECHAT_MCH_ID')) {
        throw new ApiError('PAYMENT_IDENTITY_MISMATCH', '微信支付查单结果的应用或商户不匹配。', HttpStatus.UNAUTHORIZED);
      }
      return {
        providerTransactionId: typeof result.transaction_id === 'string' ? result.transaction_id : undefined,
        amountCents: typeof amount?.total === 'number' ? amount.total : undefined,
        currency: typeof amount?.currency === 'string' ? amount.currency : undefined,
        appId: typeof result.appid === 'string' ? result.appid : undefined,
        merchantId: typeof result.mchid === 'string' ? result.mchid : undefined,
        state: tradeState === 'SUCCESS' ? 'SUCCESS' : tradeState === 'CLOSED' || tradeState === 'PAYERROR' ? 'FAILED' : 'PENDING',
        raw: result,
      };
    } catch (error) {
      if (error instanceof ApiError && error.getStatus() === HttpStatus.NOT_FOUND) {
        return { state: 'NOT_FOUND', raw: {} };
      }
      throw error;
    }
  }

  async close(outTradeNo: string): Promise<void> {
    await this.request<void>(
      'POST',
      `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}/close`,
      { mchid: this.required('WECHAT_MCH_ID') },
    );
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    const result = await this.request<Record<string, unknown>>('POST', '/v3/refund/domestic/refunds', {
      out_trade_no: input.outTradeNo,
      out_refund_no: input.outRefundNo,
      reason: input.reason.slice(0, 80),
      notify_url: this.required('WECHAT_REFUND_NOTIFY_URL'),
      amount: { refund: input.amountCents, total: input.totalCents, currency: 'CNY' },
    });
    return {
      providerRefundId: String(result.refund_id ?? ''),
      state: result.status === 'SUCCESS' ? 'SUCCEEDED' : result.status === 'PROCESSING' ? 'PROCESSING' : 'FAILED',
    };
  }

  async parseRefundNotification(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<RefundNotification> {
    const resource = this.verifyAndDecrypt(rawBody, headers);
    const amount = resource.amount as Record<string, unknown> | undefined;
    if (resource.mchid !== this.required('WECHAT_MCH_ID')) {
      throw new ApiError('REFUND_IDENTITY_MISMATCH', '微信退款通知的商户不匹配。', HttpStatus.UNAUTHORIZED);
    }
    return {
      outRefundNo: String(resource.out_refund_no ?? ''),
      providerRefundId: String(resource.refund_id ?? ''),
      success: resource.refund_status === 'SUCCESS',
      amountCents: typeof amount?.refund === 'number' ? amount.refund : undefined,
      raw: resource,
    };
  }

  async queryRefund(outRefundNo: string): Promise<RefundResult> {
    try {
      const result = await this.request<Record<string, unknown>>(
        'GET',
        `/v3/refund/domestic/refunds/${encodeURIComponent(outRefundNo)}`,
      );
      return {
        providerRefundId: String(result.refund_id ?? ''),
        state: result.status === 'SUCCESS' ? 'SUCCEEDED' : result.status === 'PROCESSING' ? 'PROCESSING' : 'FAILED',
      };
    } catch (error) {
      if (error instanceof ApiError && error.getStatus() === HttpStatus.NOT_FOUND) {
        return { providerRefundId: '', state: 'NOT_FOUND' };
      }
      throw error;
    }
  }

  private async request<T>(method: 'GET' | 'POST', path: string, data?: unknown): Promise<T> {
    const body = data === undefined ? '' : JSON.stringify(data);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = randomBytes(16).toString('hex');
    const signature = this.sign(`${method}\n${path}\n${timestamp}\n${nonce}\n${body}\n`);
    const authorization = [
      `mchid=\"${this.required('WECHAT_MCH_ID')}\"`,
      `nonce_str=\"${nonce}\"`,
      `signature=\"${signature}\"`,
      `timestamp=\"${timestamp}\"`,
      `serial_no=\"${this.required('WECHAT_MCH_SERIAL_NO')}\"`,
    ].join(',');
    const response = await fetch(`${this.apiBase}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `WECHATPAY2-SHA256-RSA2048 ${authorization}`,
        'User-Agent': 'xiyi-api/1.0',
      },
      ...(body ? { body } : {}),
      signal: AbortSignal.timeout(8_000),
    });
    const raw = await response.text();
    if (!response.ok) {
      let message = `WeChat Pay request failed (${response.status}).`;
      try {
        const failure = JSON.parse(raw) as { message?: string };
        if (failure.message) message = failure.message;
      } catch { /* response was not JSON */ }
      throw new ApiError('WECHAT_PAY_ERROR', message, response.status === 404 ? HttpStatus.NOT_FOUND : HttpStatus.BAD_GATEWAY);
    }
    const responseTimestamp = response.headers.get('wechatpay-timestamp');
    const responseNonce = response.headers.get('wechatpay-nonce');
    const responseSignature = response.headers.get('wechatpay-signature');
    const responseSerial = response.headers.get('wechatpay-serial');
    if (!responseTimestamp || !responseNonce || !responseSignature || !responseSerial) {
      throw new ApiError('MISSING_WECHAT_RESPONSE_SIGNATURE', '微信支付响应缺少验签头。', HttpStatus.BAD_GATEWAY);
    }
    this.assertPlatformCertificateSerial(responseSerial);
    this.verifyPlatformSignature(`${responseTimestamp}\n${responseNonce}\n${raw}\n`, responseSignature);
    return (raw ? JSON.parse(raw) : undefined) as T;
  }

  private decryptResource(resource: WechatEncryptedResource): Record<string, unknown> {
    const key = Buffer.from(this.required('WECHAT_API_V3_KEY'), 'utf8');
    const encrypted = Buffer.from(resource.ciphertext, 'base64');
    const ciphertext = encrypted.subarray(0, encrypted.length - 16);
    const authTag = encrypted.subarray(encrypted.length - 16);
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(resource.nonce, 'utf8'));
    decipher.setAuthTag(authTag);
    decipher.setAAD(Buffer.from(resource.associated_data ?? '', 'utf8'));
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(plaintext) as Record<string, unknown>;
  }

  private verifyAndDecrypt(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Record<string, unknown> {
    const timestamp = this.singleHeader(headers, 'wechatpay-timestamp');
    const nonce = this.singleHeader(headers, 'wechatpay-nonce');
    const signature = this.singleHeader(headers, 'wechatpay-signature');
    this.assertPlatformCertificateSerial(this.singleHeader(headers, 'wechatpay-serial'));
    this.verifyPlatformSignature(`${timestamp}\n${nonce}\n${rawBody.toString('utf8')}\n`, signature);
    const envelope = JSON.parse(rawBody.toString('utf8')) as { resource?: WechatEncryptedResource };
    if (!envelope.resource || envelope.resource.algorithm !== 'AEAD_AES_256_GCM') {
      throw new ApiError('INVALID_PAYMENT_NOTIFICATION', '微信支付通知资源无效。', HttpStatus.BAD_REQUEST);
    }
    return this.decryptResource(envelope.resource);
  }

  private sign(message: string): string {
    const signer = createSign('RSA-SHA256');
    signer.update(message);
    signer.end();
    return signer.sign(Buffer.from(this.required('WECHAT_MCH_PRIVATE_KEY_BASE64'), 'base64').toString('utf8'), 'base64');
  }

  private verifyPlatformSignature(message: string, signature: string): void {
    const verifier = createVerify('RSA-SHA256');
    verifier.update(message);
    verifier.end();
    const certificate = Buffer.from(this.required('WECHAT_PLATFORM_CERTIFICATE_BASE64'), 'base64').toString('utf8');
    if (!verifier.verify(certificate, signature, 'base64')) {
      throw new ApiError('INVALID_PAYMENT_SIGNATURE', '微信支付签名校验失败。', HttpStatus.UNAUTHORIZED);
    }
  }

  private assertPlatformCertificateSerial(serial: string): void {
    if (serial !== this.required('WECHAT_PLATFORM_CERTIFICATE_SERIAL_NO')) {
      throw new ApiError('UNKNOWN_WECHAT_CERTIFICATE', '微信支付平台证书序列号不受信任。', HttpStatus.UNAUTHORIZED);
    }
  }

  private required(key: string): string {
    return this.config.getOrThrow<string>(key);
  }

  private singleHeader(headers: Record<string, string | string[] | undefined>, name: string): string {
    const value = headers[name];
    if (typeof value !== 'string') {
      throw new ApiError('INVALID_PAYMENT_NOTIFICATION', `缺少 ${name}。`, HttpStatus.BAD_REQUEST);
    }
    return value;
  }
}
