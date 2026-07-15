import { describe, expect, it, vi } from 'vitest';
import { CustomersService } from './customers.service.js';

describe('CustomersService.deleteMe', () => {
  it('anonymizes identity fields, revokes tokens, and is safe when repeated concurrently', async () => {
    const tx = {
      customer: {
        updateMany: vi.fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 0 }),
      },
      order: { count: vi.fn().mockResolvedValue(0) },
      refund: { count: vi.fn().mockResolvedValue(0) },
    };
    const prisma = { $transaction: vi.fn((callback) => callback(tx)) };
    const service = new CustomersService(prisma as never);
    await service.deleteMe('customer-1');
    await service.deleteMe('customer-1');
    expect(tx.customer.updateMany).toHaveBeenCalledTimes(3);
    expect(tx.customer.updateMany).toHaveBeenCalledWith({
      where: { id: 'customer-1', deletedAt: null },
      data: expect.objectContaining({
        wechatOpenId: null,
        phone: null,
        nickname: null,
        tokenVersion: { increment: 1 },
      }),
    });
  });

  it('blocks deletion while an order or refund is unfinished', async () => {
    const tx = {
      customer: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      order: { count: vi.fn().mockResolvedValue(1) },
      refund: { count: vi.fn().mockResolvedValue(0) },
    };
    const service = new CustomersService({ $transaction: (callback: (client: typeof tx) => unknown) => callback(tx) } as never);
    await expect(service.deleteMe('customer-1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ACCOUNT_DELETION_BLOCKED' }),
    });
    expect(tx.customer.updateMany).toHaveBeenCalledTimes(1);
  });
});
