import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const WECHAT_API_ORIGIN = 'https://api.weixin.qq.com';
const REQUEST_TIMEOUT_MS = 10_000;

type WechatErrorResponse = { errcode?: number; errmsg?: string };

export class WechatOperationError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'WechatOperationError';
  }
}

export interface SubscriptionMessageRequest {
  recipientOpenId: string;
  templateId: string;
  page?: string;
  miniprogramState: 'developer' | 'trial' | 'formal';
  language: 'zh_CN' | 'en_US' | 'zh_HK' | 'zh_TW';
  data: Record<string, { value: string }>;
}

export interface ShippingInfoRequest {
  providerTransactionId: string | null;
  outTradeNo: string;
  merchantId: string;
  payerOpenId: string;
  itemDescription: string;
  uploadedAt: Date;
}

@Injectable()
export class WechatPlatformClient {
  private accessToken?: { value: string; refreshAt: number };
  private accessTokenRequest?: Promise<string>;

  constructor(private readonly config: ConfigService) {}

  async sendSubscriptionMessage(input: SubscriptionMessageRequest): Promise<void> {
    await this.post('/cgi-bin/message/subscribe/send', {
      touser: input.recipientOpenId,
      template_id: input.templateId,
      ...(input.page ? { page: input.page } : {}),
      miniprogram_state: input.miniprogramState,
      lang: input.language,
      data: input.data,
    });
  }

  async uploadLocalDelivery(input: ShippingInfoRequest): Promise<void> {
    const orderKey = input.providerTransactionId
      ? { order_number_type: 2, transaction_id: input.providerTransactionId }
      : { order_number_type: 1, mchid: input.merchantId, out_trade_no: input.outTradeNo };
    await this.post('/wxa/sec/order/upload_shipping_info', {
      order_key: orderKey,
      logistics_type: 2,
      delivery_mode: 1,
      is_all_delivered: true,
      shipping_list: [{ item_desc: input.itemDescription }],
      upload_time: input.uploadedAt.toISOString(),
      payer: { openid: input.payerOpenId },
    });
  }

  private async post(path: string, body: unknown): Promise<void> {
    const accessToken = await this.getAccessToken();
    const response = await this.safeFetch(
      `${WECHAT_API_ORIGIN}${path}?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    const result = await this.readJson(response);
    if (!response.ok) throw new WechatOperationError(`HTTP_${response.status}`);
    const errorCode = typeof result.errcode === 'number' ? result.errcode : -1;
    if (errorCode !== 0) throw new WechatOperationError(`WECHAT_${errorCode}`);
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.accessToken.refreshAt > Date.now()) return this.accessToken.value;
    this.accessTokenRequest ??= this.fetchAccessToken().finally(() => {
      this.accessTokenRequest = undefined;
    });
    return this.accessTokenRequest;
  }

  private async fetchAccessToken(): Promise<string> {
    const appId = this.config.getOrThrow<string>('WECHAT_APP_ID');
    const appSecret = this.config.getOrThrow<string>('WECHAT_APP_SECRET');
    const query = new URLSearchParams({ grant_type: 'client_credential', appid: appId, secret: appSecret });
    const response = await this.safeFetch(`${WECHAT_API_ORIGIN}/cgi-bin/token?${query}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const result = await this.readJson(response) as WechatErrorResponse & { access_token?: string; expires_in?: number };
    if (!response.ok) throw new WechatOperationError(`TOKEN_HTTP_${response.status}`);
    if (!result.access_token || !result.expires_in) {
      const errorCode = typeof result.errcode === 'number' ? result.errcode : -1;
      throw new WechatOperationError(`TOKEN_WECHAT_${errorCode}`);
    }
    const refreshInSeconds = Math.max(60, result.expires_in - 300);
    this.accessToken = { value: result.access_token, refreshAt: Date.now() + refreshInSeconds * 1_000 };
    return result.access_token;
  }

  private async safeFetch(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, init);
    } catch {
      // Never propagate a fetch error containing a URL: the token endpoint URL
      // includes the AppSecret and the business endpoints include access_token.
      throw new WechatOperationError('NETWORK_ERROR');
    }
  }

  private async readJson(response: Response): Promise<WechatErrorResponse> {
    try {
      return await response.json() as WechatErrorResponse;
    } catch {
      throw new WechatOperationError('INVALID_RESPONSE');
    }
  }
}
