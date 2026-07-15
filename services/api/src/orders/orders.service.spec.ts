import { FulfillmentType } from '@xiyi/contracts';
import { QuoteStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { OrdersService } from './orders.service.js';

describe('OrdersService.create', () => {
  it('uses the already-validated quote address and business date and reserves stock conditionally', async () => {
    const quotedAddress = {
      recipientName: '甲', phone: '13800138000', province: '广东省', city: '深圳市', district: '南山区', detail: '报价地址 1 号',
    };
    const inventoryDate = new Date('2026-07-15T00:00:00.000Z');
    const tx = {
      idempotencyKey: { create: vi.fn(), update: vi.fn() },
      quote: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'quote-1', storeId: 'store-nanshan', status: QuoteStatus.ACTIVE,
          expiresAt: new Date(Date.now() + 60_000), fulfillmentType: FulfillmentType.DELIVERY,
          businessDate: inventoryDate, addressSnapshot: quotedAddress,
          itemSubtotalCents: 800, packagingFeeCents: 100, deliveryFeeCents: 300, discountCents: 0, payableCents: 1200,
          store: { isOpen: true, acceptingOrders: true, estimatedMinutes: 35 },
          lines: [{
            productId: 'product-1', skuId: 'sku-1', name: '桂花糕', imageUrl: 'https://cdn.example.test/a.webp',
            unitPriceCents: 800, quantity: 1, subtotalCents: 800,
          }],
        }),
        update: vi.fn(),
      },
      customer: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ id: 'customer-1', phone: '13900139000' }),
      },
      sku: { findUnique: vi.fn().mockResolvedValue({ id: 'sku-1', active: true, stockQuantity: 10 }) },
      dailyInventory: {
        upsert: vi.fn().mockResolvedValue({ id: 'inventory-1' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      order: { create: vi.fn().mockResolvedValue({ id: 'order-1' }) },
    };
    const prisma = {
      idempotencyKey: { findUnique: vi.fn().mockResolvedValue(null) },
      quote: {
        findUnique: vi.fn().mockResolvedValue({
          status: QuoteStatus.ACTIVE,
          expiresAt: new Date(Date.now() + 60_000),
        }),
      },
      $transaction: vi.fn((callback) => callback(tx)),
    };
    const service = new OrdersService(prisma as never, {} as never);
    vi.spyOn(service, 'getDetail').mockResolvedValue({} as never);
    await service.create('customer-1', 'checkout-attempt-1', {
      quoteId: 'quote-1', contactName: '甲', contactPhone: '13700137000', utensilRequired: false, note: '',
      address: {
        recipientName: '乙', phone: '13600136000', province: '广东省', city: '深圳市', district: '福田区', detail: '未报价地址 2 号',
      },
    });
    expect(tx.order.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        addressSnapshot: quotedAddress,
        businessDate: inventoryDate,
      }),
    }));
    expect(tx.dailyInventory.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ remainingQuantity: { gte: 1 } }),
    }));
  });

});
