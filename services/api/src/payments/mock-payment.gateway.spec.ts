import { describe, expect, it } from 'vitest';
import { MockPaymentGateway } from './mock-payment.gateway.js';

const config = {
  get: (key: string) => key === 'MOCK_PAYMENT_NOTIFY_TOKEN' ? 'signed-local-token' : undefined,
};

describe('MockPaymentGateway', () => {
  it('does not accept unauthenticated fake payment notifications', async () => {
    const gateway = new MockPaymentGateway(config as never);
    await expect(gateway.parseNotification(
      Buffer.from(JSON.stringify({ outTradeNo: 'XY1' })),
      {},
    )).rejects.toMatchObject({ status: 401 });
  });

  it('parses an authenticated local notification', async () => {
    const gateway = new MockPaymentGateway(config as never);
    const result = await gateway.parseNotification(
      Buffer.from(JSON.stringify({ outTradeNo: 'XY1', transactionId: 'MOCK-TX', success: true })),
      { 'x-mock-payment-token': 'signed-local-token' },
    );
    expect(result).toMatchObject({ outTradeNo: 'XY1', providerTransactionId: 'MOCK-TX', success: true });
  });
});
