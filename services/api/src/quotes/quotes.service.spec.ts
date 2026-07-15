import { FulfillmentType } from '@xiyi/contracts';
import { describe, expect, it, vi } from 'vitest';
import { QuotesService } from './quotes.service.js';

const store = {
  id: 'store-1',
  isOpen: true,
  acceptingOrders: true,
  packagingFeeCents: 100,
  deliveryFeeCents: 300,
  freeDeliveryThresholdCents: 3000,
  promotionThresholdCents: 2000,
  promotionDiscountCents: 200,
  products: [
    {
      id: 'product-1',
      name: '桂花糕',
      imageUrl: 'https://cdn.example.test/osmanthus.webp',
      skus: [{ id: 'sku-1', unitPriceCents: 800, stockQuantity: 20 }],
    },
  ],
  inventories: [{ skuId: 'sku-1', remainingQuantity: 10 }],
  deliveryZones: [{
    city: '杭州市', district: '西湖区', addressKeyword: null,
    minOrderCents: 0, additionalFeeCents: 0,
  }],
};

describe('QuotesService', () => {
  it('computes all money on the server from the current SKU price', async () => {
    const prisma = {
      store: { findUnique: vi.fn().mockResolvedValue(store) },
      quote: {
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({
          id: 'quote-1',
          storeId: data.storeId,
          fulfillmentType: data.fulfillmentType,
          lines: data.lines.create.map((line: Record<string, unknown>, index: number) => ({ id: `line-${index}`, ...line })),
        })),
      },
    };
    const service = new QuotesService(prisma as never);
    const quote = await service.create({
      storeId: 'store-1',
      fulfillmentType: FulfillmentType.PICKUP,
      items: [{ productId: 'product-1', quantity: 3 }],
    });
    expect(quote.itemSubtotalCents).toBe(2400);
    expect(quote.discountCents).toBe(200);
    expect(quote.deliveryFeeCents).toBe(0);
    expect(quote.payableCents).toBe(2300);
    expect(prisma.quote.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ payableCents: 2300 }),
    }));
  });

  it('rejects a delivery address outside configured zones', async () => {
    const prisma = { store: { findUnique: vi.fn().mockResolvedValue(store) } };
    const service = new QuotesService(prisma as never);
    await expect(service.create({
      storeId: 'store-1',
      fulfillmentType: FulfillmentType.DELIVERY,
      items: [{ productId: 'product-1', quantity: 1 }],
      address: {
        recipientName: '顾客', phone: '13800138000', province: '浙江省', city: '宁波市', district: '海曙区', detail: '测试路 1 号',
      },
    })).rejects.toMatchObject({ response: expect.objectContaining({ code: 'OUTSIDE_DELIVERY_ZONE' }) });
  });

  it('returns an explicit stock error instead of silently reducing quantity', async () => {
    const prisma = {
      store: { findUnique: vi.fn().mockResolvedValue({ ...store, inventories: [{ skuId: 'sku-1', remainingQuantity: 1 }] }) },
    };
    const service = new QuotesService(prisma as never);
    await expect(service.create({
      storeId: 'store-1', fulfillmentType: FulfillmentType.PICKUP, items: [{ productId: 'product-1', quantity: 2 }],
    })).rejects.toMatchObject({ response: expect.objectContaining({ code: 'INSUFFICIENT_STOCK' }) });
  });

  it('enforces the matched delivery zone minimum on the server', async () => {
    const prisma = {
      store: {
        findUnique: vi.fn().mockResolvedValue({
          ...store,
          deliveryZones: [{ ...store.deliveryZones[0], minOrderCents: 2000 }],
        }),
      },
    };
    const service = new QuotesService(prisma as never);
    await expect(service.create({
      storeId: 'store-1',
      fulfillmentType: FulfillmentType.DELIVERY,
      items: [{ productId: 'product-1', quantity: 1 }],
      address: {
        recipientName: '顾客', phone: '13800138000', province: '浙江省', city: '杭州市', district: '西湖区', detail: '测试路 1 号',
      },
    })).rejects.toMatchObject({ response: expect.objectContaining({ code: 'DELIVERY_MINIMUM_NOT_MET' }) });
  });
});
