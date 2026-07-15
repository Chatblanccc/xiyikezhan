import { OrderStatus, PaymentStatus } from '@xiyi/contracts';
import { describe, expect, it, vi } from 'vitest';
import { PaymentsService } from './payments.service.js';

describe('PaymentsService notifications', () => {
  it('handles duplicate successful notifications idempotently', async () => {
    const tx = {
      payment: { findUnique: vi.fn().mockResolvedValue({ status: PaymentStatus.PAID, orderId: 'order-1', order: {} }) },
      order: { update: vi.fn() },
      orderEvent: { create: vi.fn() },
    };
    const prisma = { $transaction: vi.fn((callback) => callback(tx)) };
    const service = new PaymentsService(prisma as never, {} as never);
    await service.handleNotification({ outTradeNo: 'XY1', providerTransactionId: 'TX1', success: true, raw: {} });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(tx.orderEvent.create).not.toHaveBeenCalled();
  });

  it('automatically refunds a successful payment that arrives after timeout close', async () => {
    const tx = {
      payment: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'payment-1', status: PaymentStatus.PROCESSING, orderId: 'order-1',
          order: { status: OrderStatus.CLOSED },
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      order: {
        updateMany: vi.fn()
          .mockResolvedValueOnce({ count: 0 })
          .mockResolvedValueOnce({ count: 1 }),
      },
      orderEvent: { create: vi.fn() },
    };
    const prisma = { $transaction: vi.fn((callback) => callback(tx)) };
    const service = new PaymentsService(prisma as never, {} as never);
    const refund = vi.spyOn(service, 'requestRefund').mockResolvedValue({ id: 'refund-1', status: 'SUCCEEDED' });
    await service.handleNotification({ outTradeNo: 'XY1', providerTransactionId: 'TX1', success: true, raw: {} });
    expect(tx.order.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: { paymentStatus: PaymentStatus.PAID },
    }));
    expect(refund).toHaveBeenCalledWith('order-1', undefined, expect.stringContaining('自动退款'), 'system');
  });

  it('resubmits a missing refund with the same provider idempotency number', async () => {
    const prisma = {
      refund: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'refund-1', outRefundNo: 'R-SAME', status: 'PROCESSING', amountCents: 1200, reason: '自动退款',
          order: { payment: { outTradeNo: 'XY1', amountCents: 1200 } },
        }),
        update: vi.fn(),
      },
    };
    const gateway = {
      queryRefund: vi.fn().mockResolvedValue({ providerRefundId: '', state: 'NOT_FOUND' }),
      refund: vi.fn().mockResolvedValue({ providerRefundId: 'WX-R1', state: 'PROCESSING' }),
    };
    const service = new PaymentsService(prisma as never, gateway as never);
    await expect(service.queryAndApplyRefund('R-SAME')).resolves.toBe('unchanged');
    expect(gateway.refund).toHaveBeenCalledWith(expect.objectContaining({ outRefundNo: 'R-SAME' }));
  });
});
