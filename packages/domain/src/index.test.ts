import { describe, expect, it } from 'vitest';
import {
  AdminOrderAction,
  FulfillmentType,
  OrderStatus,
  asMoneyCents,
} from '@xiyi/contracts';
import { calculatePricing, transitionOrder } from './index.js';

describe('calculatePricing', () => {
  it('calculates delivery, packaging and full-reduction in cents', () => {
    const result = calculatePricing(
      [
        { unitPriceCents: asMoneyCents(380), quantity: 4 },
        { unitPriceCents: asMoneyCents(600), quantity: 1 },
      ],
      FulfillmentType.DELIVERY,
      {
        packagingFeeCents: asMoneyCents(100),
        deliveryFeeCents: asMoneyCents(300),
        freeDeliveryThresholdCents: asMoneyCents(5000),
        promotionThresholdCents: asMoneyCents(2500),
        promotionDiscountCents: asMoneyCents(300),
      },
    );

    expect(result).toEqual({
      itemSubtotalCents: 2120,
      packagingFeeCents: 100,
      deliveryFeeCents: 300,
      discountCents: 0,
      payableCents: 2520,
    });
  });

  it('does not charge delivery for pickup', () => {
    const result = calculatePricing(
      [{ unitPriceCents: asMoneyCents(3000), quantity: 1 }],
      FulfillmentType.PICKUP,
      {
        packagingFeeCents: asMoneyCents(100),
        deliveryFeeCents: asMoneyCents(300),
        freeDeliveryThresholdCents: null,
        promotionThresholdCents: asMoneyCents(2500),
        promotionDiscountCents: asMoneyCents(300),
      },
    );
    expect(result.deliveryFeeCents).toBe(0);
    expect(result.discountCents).toBe(300);
    expect(result.payableCents).toBe(2800);
  });
});

describe('transitionOrder', () => {
  it('routes ready state by fulfillment type', () => {
    expect(transitionOrder(OrderStatus.PREPARING, AdminOrderAction.MARK_READY, FulfillmentType.DELIVERY))
      .toBe(OrderStatus.READY_FOR_DELIVERY);
    expect(transitionOrder(OrderStatus.PREPARING, AdminOrderAction.MARK_READY, FulfillmentType.PICKUP))
      .toBe(OrderStatus.READY_FOR_PICKUP);
  });

  it('rejects invalid transitions', () => {
    expect(() => transitionOrder(OrderStatus.COMPLETED, AdminOrderAction.ACCEPT, FulfillmentType.DELIVERY))
      .toThrow(/not allowed/);
  });
});
