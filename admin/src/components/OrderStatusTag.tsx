import type { OrderStatus } from '@xiyi/contracts';
import { Tag } from 'antd';
import { orderStatusMeta } from '../lib/order';

interface OrderStatusTagProps {
  status: OrderStatus;
}

export function OrderStatusTag({ status }: OrderStatusTagProps): JSX.Element {
  const meta = orderStatusMeta[status];
  return (
    <Tag bordered={false} color={meta.color}>
      {meta.label}
    </Tag>
  );
}
