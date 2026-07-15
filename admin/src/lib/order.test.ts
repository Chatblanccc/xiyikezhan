import { AdminOrderAction, FulfillmentType, OrderStatus } from '@xiyi/contracts';
import { describe, expect, it } from 'vitest';
import { getAvailableOrderActions, nextOrderStatus, orderStatusMeta } from './order';

describe('order workflow', () => {
  it('offers accept and reject for paid orders waiting for the store', () => {
    expect(
      getAvailableOrderActions(OrderStatus.PAID_WAITING_ACCEPTANCE, FulfillmentType.DELIVERY),
    ).toEqual([AdminOrderAction.ACCEPT, AdminOrderAction.REJECT]);
  });

  it('routes ready orders by fulfillment type', () => {
    expect(nextOrderStatus(AdminOrderAction.MARK_READY, FulfillmentType.DELIVERY)).toBe(
      OrderStatus.READY_FOR_DELIVERY,
    );
    expect(nextOrderStatus(AdminOrderAction.MARK_READY, FulfillmentType.PICKUP)).toBe(
      OrderStatus.READY_FOR_PICKUP,
    );
  });

  it('has a readable label for every public order state', () => {
    Object.values(OrderStatus).forEach((status) => {
      expect(orderStatusMeta[status].label.length).toBeGreaterThan(0);
    });
  });
});
