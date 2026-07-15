import { OrderStatus } from '@xiyi/contracts';
import { describe, expect, it, vi } from 'vitest';
import { JobsService } from './jobs.service.js';

describe('JobsService.closeExpiredOrders', () => {
  it('closes only still-pending orders and releases their reservation', async () => {
    const order = {
      id: 'order-1', storeId: 'store-1', businessDate: new Date('2026-07-15T00:00:00.000Z'),
      items: [{ skuId: 'sku-1', quantity: 2 }],
    };
    const tx = {
      order: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      dailyInventory: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      orderEvent: { create: vi.fn() },
    };
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([order]) },
      $transaction: vi.fn((callback) => callback(tx)),
    };
    const payments = { closeProviderPayment: vi.fn() };
    const service = new JobsService(prisma as never, payments as never, {} as never);
    await expect(service.closeExpiredOrders()).resolves.toEqual({ inspected: 1, closed: 1 });
    expect(tx.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: OrderStatus.PENDING_PAYMENT }),
    }));
    expect(tx.dailyInventory.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        remainingQuantity: { increment: 2 },
        reservedQuantity: { decrement: 2 },
        version: { increment: 1 },
      },
    }));
  });

  it('does not release stock if another worker already changed the order state', async () => {
    const tx = {
      order: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      dailyInventory: { updateMany: vi.fn() },
      orderEvent: { create: vi.fn() },
    };
    const prisma = {
      order: { findMany: vi.fn().mockResolvedValue([{ id: 'order-1', storeId: 'store-1', items: [] }]) },
      $transaction: vi.fn((callback) => callback(tx)),
    };
    const payments = { closeProviderPayment: vi.fn() };
    const service = new JobsService(prisma as never, payments as never, {} as never);
    await expect(service.closeExpiredOrders()).resolves.toEqual({ inspected: 1, closed: 0 });
    expect(tx.dailyInventory.updateMany).not.toHaveBeenCalled();
  });
});
