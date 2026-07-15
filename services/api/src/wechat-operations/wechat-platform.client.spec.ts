import { afterEach, describe, expect, it, vi } from 'vitest';
import { WechatOperationError, WechatPlatformClient } from './wechat-platform.client.js';

const config = {
  getOrThrow: vi.fn((key: string) => key === 'WECHAT_APP_ID' ? 'wx-app' : 'server-secret'),
};

describe('WechatPlatformClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('uploads local-delivery shipping info using the provider transaction id', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'access-token', expires_in: 7200 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ errcode: 0, errmsg: 'ok' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new WechatPlatformClient(config as never);

    await client.uploadLocalDelivery({
      providerTransactionId: '420000000001',
      outTradeNo: 'XY-PAY-1',
      merchantId: 'merchant-1',
      payerOpenId: 'openid-secret',
      itemDescription: '山野时蔬包×2',
      uploadedAt: new Date('2026-07-15T02:00:00.000Z'),
    });

    const request = fetchMock.mock.calls[1];
    expect(request?.[0]).toContain('/wxa/sec/order/upload_shipping_info?access_token=');
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({
      order_key: { order_number_type: 2, transaction_id: '420000000001' },
      logistics_type: 2,
      delivery_mode: 1,
      is_all_delivered: true,
      shipping_list: [{ item_desc: '山野时蔬包×2' }],
      upload_time: '2026-07-15T02:00:00.000Z',
      payer: { openid: 'openid-secret' },
    });
  });

  it('does not propagate a token URL or secret when network access fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('url contains server-secret')));
    const client = new WechatPlatformClient(config as never);
    const error = await client.sendSubscriptionMessage({
      recipientOpenId: 'openid-secret',
      templateId: 'real-id',
      miniprogramState: 'formal',
      language: 'zh_CN',
      data: { phrase1: { value: '已接单' } },
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(WechatOperationError);
    expect(error).toMatchObject({ code: 'NETWORK_ERROR', message: 'NETWORK_ERROR' });
    expect(String(error)).not.toContain('server-secret');
  });
});
