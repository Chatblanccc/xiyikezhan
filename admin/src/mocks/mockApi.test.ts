import { AdminOrderAction, OrderStatus, asMoneyCents } from '@xiyi/contracts';
import { describe, expect, it } from 'vitest';
import { mockStoreId } from './data';
import { MockAdminApi } from './mockApi';

describe('MockAdminApi', () => {
  it('filters orders and persists a valid workflow action', async () => {
    const api = new MockAdminApi();
    const pendingPage = await api.listOrders(mockStoreId, {
      page: 1,
      pageSize: 20,
      status: OrderStatus.PAID_WAITING_ACCEPTANCE,
    });
    expect(pendingPage.total).toBeGreaterThan(0);

    const updated = await api.updateOrder(pendingPage.items[0]!.id, AdminOrderAction.ACCEPT);
    expect(updated.status).toBe(OrderStatus.PREPARING);
    expect((await api.getOrder(updated.id)).status).toBe(OrderStatus.PREPARING);
  });

  it('rejects an action that is no longer valid', async () => {
    const api = new MockAdminApi();
    const completed = (await api.listOrders(mockStoreId, {
      page: 1,
      pageSize: 20,
      status: OrderStatus.COMPLETED,
    })).items[0];
    expect(completed).toBeDefined();
    await expect(api.updateOrder(completed!.id, AdminOrderAction.ACCEPT)).rejects.toThrow(
      '订单状态已变化',
    );
  });

  it('paginates on the server contract and reveals the phone only in order detail', async () => {
    const api = new MockAdminApi();
    const page = await api.listOrders(mockStoreId, { page: 2, pageSize: 3 });
    expect(page.items).toHaveLength(3);
    expect(page.total).toBeGreaterThan(page.items.length);
    expect(page.items[0]).not.toHaveProperty('contactPhone');

    const detail = await api.getOrder(page.items[0]!.id);
    expect(detail.contactPhone).toMatch(/^1\d{10}$/);
    expect(detail.contactPhoneMasked).toContain('****');
  });

  it('creates a product and creates then edits a delivery area', async () => {
    const api = new MockAdminApi();
    const product = await api.createProduct(mockStoreId, {
      categoryId: 'signature',
      name: '测试小笼包',
      description: '测试描述',
      story: '',
      unitLabel: '个',
      imageUrl: 'https://cdn.example.com/test.jpg',
      unitPriceCents: asMoneyCents(450),
      stockQuantity: 24,
      isFeatured: false,
      active: true,
    });
    expect(product.availableQuantity).toBe(24);

    const area = await api.createDeliveryArea(mockStoreId, {
      name: '科技园片区',
      district: '南山区科技园',
      deliveryFeeCents: asMoneyCents(500),
      minimumOrderCents: asMoneyCents(2000),
      enabled: true,
    });
    const updated = await api.updateDeliveryArea(mockStoreId, area.id, {
      name: '科技园片区',
      district: '南山区科技园北区',
      deliveryFeeCents: asMoneyCents(600),
      minimumOrderCents: asMoneyCents(2500),
      enabled: false,
    });
    expect(updated.district).toBe('南山区科技园北区');
    expect(updated.enabled).toBe(false);
  });
});
