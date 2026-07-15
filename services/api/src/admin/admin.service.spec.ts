import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';

describe('AdminService.updateInventory', () => {
  it('rejects an admin write when an order reservation wins the version CAS', async () => {
    const current = {
      id: 'inventory-1', version: 7, reservedQuantity: 2, soldQuantity: 1,
      totalQuantity: 10, remainingQuantity: 7,
    };
    const tx = {
      dailyInventory: {
        findUnique: vi.fn().mockResolvedValue(current),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const prisma = {
      sku: { findFirst: vi.fn().mockResolvedValue({ id: 'sku-1' }) },
      $transaction: vi.fn((callback) => callback(tx)),
    };
    const service = new AdminService(prisma as never, {} as never, {} as never);
    await expect(service.updateInventory(
      { id: 'staff-1', storeId: 'store-nanshan', role: 'ADMIN' },
      'store-nanshan',
      'sku-1',
      { inventoryDate: '2026-07-15', totalQuantity: 12 },
    )).rejects.toMatchObject({ response: expect.objectContaining({ code: 'INVENTORY_CHANGED' }) });
    expect(tx.dailyInventory.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'inventory-1', version: 7 },
    }));
  });
});
