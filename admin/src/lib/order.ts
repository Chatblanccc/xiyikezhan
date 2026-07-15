import {
  AdminOrderAction,
  FulfillmentType,
  OrderStatus,
} from '@xiyi/contracts';

export const orderStatusMeta: Record<
  OrderStatus,
  { label: string; color: string; tone: 'active' | 'warning' | 'success' | 'neutral' | 'danger' }
> = {
  [OrderStatus.PENDING_PAYMENT]: { label: '待支付', color: 'default', tone: 'neutral' },
  [OrderStatus.PAID_WAITING_ACCEPTANCE]: { label: '待接单', color: 'volcano', tone: 'danger' },
  [OrderStatus.PREPARING]: { label: '制作中', color: 'gold', tone: 'warning' },
  [OrderStatus.READY_FOR_PICKUP]: { label: '待取餐', color: 'cyan', tone: 'active' },
  [OrderStatus.READY_FOR_DELIVERY]: { label: '待配送', color: 'blue', tone: 'active' },
  [OrderStatus.DELIVERING]: { label: '配送中', color: 'geekblue', tone: 'active' },
  [OrderStatus.COMPLETED]: { label: '已完成', color: 'green', tone: 'success' },
  [OrderStatus.CLOSED]: { label: '已关闭', color: 'default', tone: 'neutral' },
  [OrderStatus.REFUNDING]: { label: '退款中', color: 'orange', tone: 'warning' },
  [OrderStatus.REFUNDED]: { label: '已退款', color: 'default', tone: 'neutral' },
};

export const actionMeta: Record<AdminOrderAction, { label: string; danger?: boolean }> = {
  [AdminOrderAction.ACCEPT]: { label: '接单' },
  [AdminOrderAction.REJECT]: { label: '拒单并退款', danger: true },
  [AdminOrderAction.START_PREPARING]: { label: '开始制作' },
  [AdminOrderAction.MARK_READY]: { label: '确认出餐' },
  [AdminOrderAction.DISPATCH]: { label: '开始配送' },
  [AdminOrderAction.COMPLETE]: { label: '完成订单' },
};

export function getAvailableOrderActions(
  status: OrderStatus,
  fulfillmentType: FulfillmentType,
): AdminOrderAction[] {
  switch (status) {
    case OrderStatus.PAID_WAITING_ACCEPTANCE:
      return [AdminOrderAction.ACCEPT, AdminOrderAction.REJECT];
    case OrderStatus.PREPARING:
      return [AdminOrderAction.MARK_READY];
    case OrderStatus.READY_FOR_DELIVERY:
      return [AdminOrderAction.DISPATCH];
    case OrderStatus.READY_FOR_PICKUP:
    case OrderStatus.DELIVERING:
      return [AdminOrderAction.COMPLETE];
    default:
      return [];
  }
}

export function nextOrderStatus(
  action: AdminOrderAction,
  fulfillmentType: FulfillmentType,
): OrderStatus {
  switch (action) {
    case AdminOrderAction.ACCEPT:
    case AdminOrderAction.START_PREPARING:
      return OrderStatus.PREPARING;
    case AdminOrderAction.REJECT:
      return OrderStatus.REFUNDING;
    case AdminOrderAction.MARK_READY:
      return fulfillmentType === FulfillmentType.PICKUP
        ? OrderStatus.READY_FOR_PICKUP
        : OrderStatus.READY_FOR_DELIVERY;
    case AdminOrderAction.DISPATCH:
      return OrderStatus.DELIVERING;
    case AdminOrderAction.COMPLETE:
      return OrderStatus.COMPLETED;
  }
}
