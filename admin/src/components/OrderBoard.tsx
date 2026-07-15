import { FulfillmentType, OrderStatus, type OrderDetail } from '@xiyi/contracts';
import { Empty } from 'antd';
import { OrderCard } from './OrderCard';

const lanes = [
  { key: 'pending', title: '待接单', hint: '优先处理', statuses: [OrderStatus.PAID_WAITING_ACCEPTANCE] },
  { key: 'preparing', title: '制作中', hint: '把控出餐', statuses: [OrderStatus.PREPARING] },
  {
    key: 'ready',
    title: '待取/待送',
    hint: '核对餐品',
    statuses: [OrderStatus.READY_FOR_PICKUP, OrderStatus.READY_FOR_DELIVERY],
  },
  { key: 'delivering', title: '配送中', hint: '关注时效', statuses: [OrderStatus.DELIVERING] },
] as const;

interface OrderBoardProps {
  orders: OrderDetail[];
  onOpenOrder: (orderId: string) => void;
}

export function OrderBoard({ orders, onOpenOrder }: OrderBoardProps): JSX.Element {
  return (
    <div className="order-board">
      {lanes.map((lane) => {
        const laneOrders = orders.filter((order) => lane.statuses.some((status) => status === order.status));
        return (
          <section className={`order-lane order-lane--${lane.key}`} key={lane.key}>
            <header>
              <span><strong>{lane.title}</strong><small>{lane.hint}</small></span>
              <b>{laneOrders.length}</b>
            </header>
            <div className="order-lane__body">
              {laneOrders.length ? (
                laneOrders.map((order) => <OrderCard key={order.id} order={order} onOpen={onOpenOrder} />)
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="本栏暂无订单" />
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
