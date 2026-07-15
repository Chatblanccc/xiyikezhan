import { ClockCircleOutlined, EnvironmentOutlined, ShopOutlined } from '@ant-design/icons';
import { FulfillmentType, type OrderDetail } from '@xiyi/contracts';
import { Button, Space, Tag, Typography } from 'antd';
import { formatMoney, formatRelativeMinutes } from '../lib/format';
import { OrderStatusTag } from './OrderStatusTag';

interface OrderCardProps {
  order: OrderDetail;
  onOpen: (orderId: string) => void;
}

export function OrderCard({ order, onOpen }: OrderCardProps): JSX.Element {
  const isDelivery = order.fulfillmentType === FulfillmentType.DELIVERY;
  return (
    <article className="order-card">
      <div className="order-card__topline">
        <Typography.Text strong>#{order.orderNumber.slice(-4)}</Typography.Text>
        <OrderStatusTag status={order.status} />
      </div>
      <Space size={6} wrap>
        <Tag icon={isDelivery ? <EnvironmentOutlined /> : <ShopOutlined />}>
          {isDelivery ? '外送' : '自取'}
        </Tag>
        <span className="order-card__time"><ClockCircleOutlined /> {formatRelativeMinutes(order.createdAt)}</span>
      </Space>
      <div className="order-card__items">
        {order.items.map((item) => (
          <div key={item.productId}>
            <span>{item.name}</span>
            <b>× {item.quantity}</b>
          </div>
        ))}
      </div>
      <div className="order-card__footer">
        <span><small>实付</small><strong>{formatMoney(order.payableCents)}</strong></span>
        <Button size="small" onClick={() => onOpen(order.id)}>查看处理</Button>
      </div>
    </article>
  );
}
