import {
  AdminOrderAction,
  FulfillmentType,
  OrderStatus,
  asMoneyCents,
  type MoneyCents,
} from '@xiyi/contracts';

export interface PriceLine {
  unitPriceCents: MoneyCents;
  quantity: number;
}

export interface PricingPolicy {
  packagingFeeCents: MoneyCents;
  deliveryFeeCents: MoneyCents;
  freeDeliveryThresholdCents: MoneyCents | null;
  promotionThresholdCents: MoneyCents | null;
  promotionDiscountCents: MoneyCents;
}

export interface PricingResult {
  itemSubtotalCents: MoneyCents;
  packagingFeeCents: MoneyCents;
  deliveryFeeCents: MoneyCents;
  discountCents: MoneyCents;
  payableCents: MoneyCents;
}

export const calculatePricing = (
  lines: PriceLine[],
  fulfillmentType: FulfillmentType,
  policy: PricingPolicy,
): PricingResult => {
  const subtotal = lines.reduce((sum, line) => {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new Error('Cart quantity must be a positive integer.');
    }
    return sum + line.unitPriceCents * line.quantity;
  }, 0);

  const delivery = fulfillmentType === FulfillmentType.DELIVERY
    && !(policy.freeDeliveryThresholdCents !== null && subtotal >= policy.freeDeliveryThresholdCents)
    ? policy.deliveryFeeCents
    : 0;
  const discount = policy.promotionThresholdCents !== null
    && subtotal >= policy.promotionThresholdCents
    ? Math.min(policy.promotionDiscountCents, subtotal)
    : 0;

  return {
    itemSubtotalCents: asMoneyCents(subtotal),
    packagingFeeCents: policy.packagingFeeCents,
    deliveryFeeCents: asMoneyCents(delivery),
    discountCents: asMoneyCents(discount),
    payableCents: asMoneyCents(subtotal + policy.packagingFeeCents + delivery - discount),
  };
};

const actionTargets: Record<AdminOrderAction, Partial<Record<FulfillmentType, OrderStatus>> & { any?: OrderStatus }> = {
  [AdminOrderAction.ACCEPT]: { any: OrderStatus.PREPARING },
  [AdminOrderAction.REJECT]: { any: OrderStatus.REFUNDING },
  [AdminOrderAction.START_PREPARING]: { any: OrderStatus.PREPARING },
  [AdminOrderAction.MARK_READY]: {
    [FulfillmentType.PICKUP]: OrderStatus.READY_FOR_PICKUP,
    [FulfillmentType.DELIVERY]: OrderStatus.READY_FOR_DELIVERY,
  },
  [AdminOrderAction.DISPATCH]: { [FulfillmentType.DELIVERY]: OrderStatus.DELIVERING },
  [AdminOrderAction.COMPLETE]: { any: OrderStatus.COMPLETED },
};

const allowedActions: Partial<Record<OrderStatus, AdminOrderAction[]>> = {
  [OrderStatus.PAID_WAITING_ACCEPTANCE]: [AdminOrderAction.ACCEPT, AdminOrderAction.REJECT],
  [OrderStatus.PREPARING]: [AdminOrderAction.MARK_READY],
  [OrderStatus.READY_FOR_PICKUP]: [AdminOrderAction.COMPLETE],
  [OrderStatus.READY_FOR_DELIVERY]: [AdminOrderAction.DISPATCH],
  [OrderStatus.DELIVERING]: [AdminOrderAction.COMPLETE],
};

export const transitionOrder = (
  current: OrderStatus,
  action: AdminOrderAction,
  fulfillmentType: FulfillmentType,
): OrderStatus => {
  if (!allowedActions[current]?.includes(action)) {
    throw new Error(`Action ${action} is not allowed from ${current}.`);
  }
  const target = actionTargets[action][fulfillmentType] ?? actionTargets[action].any;
  if (!target) {
    throw new Error(`Action ${action} is not valid for ${fulfillmentType}.`);
  }
  return target;
};
