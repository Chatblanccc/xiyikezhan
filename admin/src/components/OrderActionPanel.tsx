import { DollarOutlined } from '@ant-design/icons';
import { PaymentStatus, StaffRole, type AdminOrderAction, type OrderDetail } from '@xiyi/contracts';
import { Button, Popconfirm, Space } from 'antd';
import { actionMeta, getAvailableOrderActions } from '../lib/order';

interface OrderActionPanelProps {
  order: OrderDetail;
  role: StaffRole;
  loading: boolean;
  onAction: (action: AdminOrderAction, reason?: string) => void;
  onRefund: () => void;
}

export function OrderActionPanel({
  order,
  role,
  loading,
  onAction,
  onRefund,
}: OrderActionPanelProps): JSX.Element {
  const actions = getAvailableOrderActions(order.status, order.fulfillmentType);
  const canRefund = role === StaffRole.ADMIN && order.paymentStatus === PaymentStatus.PAID;

  return (
    <div className="order-action-panel">
      <Space wrap>
        {actions.map((action) => {
          const meta = actionMeta[action];
          const button = (
            <Button
              type={meta.danger ? 'default' : 'primary'}
              danger={meta.danger}
              loading={loading}
              onClick={meta.danger ? undefined : () => onAction(action)}
            >
              {meta.label}
            </Button>
          );
          return meta.danger ? (
            <Popconfirm
              key={action}
              title="确认拒绝该订单？"
              description="系统会立即发起全额退款，请先与顾客沟通。"
              okText="拒单并退款"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() => onAction(action, '门店当前无法履约')}
            >
              {button}
            </Popconfirm>
          ) : (
            <span key={action}>{button}</span>
          );
        })}
        {canRefund ? (
          <Button icon={<DollarOutlined />} onClick={onRefund}>
            发起退款
          </Button>
        ) : null}
      </Space>
      {role !== StaffRole.ADMIN ? <small>退款及敏感操作仅管理员可执行</small> : null}
    </div>
  );
}
