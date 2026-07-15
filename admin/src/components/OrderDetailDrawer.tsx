import {
  EnvironmentOutlined,
  PhoneOutlined,
  ShopOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  FulfillmentType,
  AdminOrderAction,
  asMoneyCents,
} from '@xiyi/contracts';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Descriptions,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Space,
  Timeline,
  Typography,
} from 'antd';
import { useState } from 'react';
import { adminApi } from '../lib/api';
import { formatDateTime, formatMoney } from '../lib/format';
import { useOrderOperations } from '../hooks/useOrderOperations';
import { useSession } from '../providers/SessionProvider';
import { DataState } from './DataState';
import { OrderActionPanel } from './OrderActionPanel';
import { OrderStatusTag } from './OrderStatusTag';

interface RefundFormValues {
  amountYuan: number;
  reason: string;
}

interface CourierFormValues {
  courierName: string;
  courierPhone: string;
}

interface OrderDetailDrawerProps {
  orderId: string | null;
  open: boolean;
  onClose: () => void;
}

export function OrderDetailDrawer({ orderId, open, onClose }: OrderDetailDrawerProps): JSX.Element {
  const [refundOpen, setRefundOpen] = useState(false);
  const [courierOpen, setCourierOpen] = useState(false);
  const [refundForm] = Form.useForm<RefundFormValues>();
  const [courierForm] = Form.useForm<CourierFormValues>();
  const { session } = useSession();
  const { actionMutation, refundMutation } = useOrderOperations();
  const orderQuery = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => adminApi.getOrder(orderId ?? ''),
    enabled: open && Boolean(orderId),
  });

  const order = orderQuery.data;

  const runAction = (action: AdminOrderAction, reason?: string): void => {
    if (!orderId) return;
    if (action === AdminOrderAction.DISPATCH) {
      setCourierOpen(true);
      return;
    }
    actionMutation.mutate({ orderId, action, reason });
  };

  const submitCourier = async (): Promise<void> => {
    if (!orderId) return;
    const values = await courierForm.validateFields();
    actionMutation.mutate(
      {
        orderId,
        action: AdminOrderAction.DISPATCH,
        courierName: values.courierName,
        courierPhone: values.courierPhone,
      },
      {
        onSuccess: () => {
          setCourierOpen(false);
          courierForm.resetFields();
        },
      },
    );
  };

  const submitRefund = async (): Promise<void> => {
    if (!orderId) return;
    const values = await refundForm.validateFields();
    refundMutation.mutate(
      {
        orderId,
        input: {
          amountCents: asMoneyCents(Math.round(values.amountYuan * 100)),
          reason: values.reason,
        },
      },
      {
        onSuccess: () => {
          setRefundOpen(false);
          refundForm.resetFields();
        },
      },
    );
  };

  return (
    <>
      <Drawer
        title={order ? `订单 #${order.orderNumber.slice(-4)}` : '订单详情'}
        width={600}
        open={open}
        onClose={onClose}
        destroyOnClose
        extra={order ? <OrderStatusTag status={order.status} /> : null}
        footer={
          order && session ? (
            <OrderActionPanel
              order={order}
              role={session.role}
              loading={actionMutation.isPending}
              onAction={runAction}
              onRefund={() => {
                refundForm.setFieldsValue({ amountYuan: order.payableCents / 100 });
                setRefundOpen(true);
              }}
            />
          ) : null
        }
      >
        <DataState
          loading={orderQuery.isLoading}
          error={orderQuery.error}
          onRetry={() => void orderQuery.refetch()}
        >
          {order ? (
            <div className="order-detail">
              <div className="order-detail__hero">
                <div>
                  <span>实付金额</span>
                  <strong>{formatMoney(order.payableCents)}</strong>
                </div>
                <div>
                  <span>下单时间</span>
                  <strong>{formatDateTime(order.createdAt)}</strong>
                </div>
              </div>

              <Typography.Title level={5}>顾客与履约</Typography.Title>
              <Descriptions column={1} size="small" colon={false}>
                <Descriptions.Item label={<><UserOutlined /> 联系人</>}>
                  {order.contactName}
                </Descriptions.Item>
                <Descriptions.Item label={<><PhoneOutlined /> 手机号</>}>
                  <Space size={4} wrap>
                    <Typography.Link href={`tel:${order.contactPhone}`}>
                      {order.contactPhone}
                    </Typography.Link>
                    <Typography.Text type="secondary">（仅详情授权可见）</Typography.Text>
                  </Space>
                </Descriptions.Item>
                <Descriptions.Item
                  label={
                    order.fulfillmentType === FulfillmentType.DELIVERY ? (
                      <><EnvironmentOutlined /> 配送地址</>
                    ) : (
                      <><ShopOutlined /> 到店自取</>
                    )
                  }
                >
                  {order.fulfillmentType === FulfillmentType.DELIVERY
                    ? order.addressText
                    : `取餐码 ${order.pickupCode ?? '待生成'}`}
                </Descriptions.Item>
              </Descriptions>
              {order.note ? <Alert type="info" showIcon message={`顾客备注：${order.note}`} /> : null}

              <Divider />
              <Typography.Title level={5}>商品明细</Typography.Title>
              <List
                className="order-detail__items"
                dataSource={order.items}
                renderItem={(item) => (
                  <List.Item extra={<strong>{formatMoney(item.subtotalCents)}</strong>}>
                    <List.Item.Meta title={item.name} description={`${formatMoney(item.unitPriceCents)} × ${item.quantity}`} />
                  </List.Item>
                )}
              />
              <div className="order-detail__amounts">
                <span>商品小计 <b>{formatMoney(order.itemSubtotalCents)}</b></span>
                <span>配送费 <b>{formatMoney(order.deliveryFeeCents)}</b></span>
                <span>优惠 <b>− {formatMoney(order.discountCents)}</b></span>
                <span className="order-detail__total">实付 <b>{formatMoney(order.payableCents)}</b></span>
              </div>

              <Divider />
              <Typography.Title level={5}>订单进度</Typography.Title>
              <Timeline
                items={[...order.events].reverse().map((event) => ({
                  color: event === order.events.at(-1) ? 'green' : 'gray',
                  children: (
                    <Space direction="vertical" size={0}>
                      <Typography.Text strong>{event.title}</Typography.Text>
                      {event.detail ? <Typography.Text type="secondary">{event.detail}</Typography.Text> : null}
                      <Typography.Text type="secondary">{formatDateTime(event.createdAt)}</Typography.Text>
                    </Space>
                  ),
                }))}
              />
            </div>
          ) : null}
        </DataState>
      </Drawer>

      <Modal
        title="发起退款"
        open={refundOpen}
        okText="确认提交"
        cancelText="取消"
        confirmLoading={refundMutation.isPending}
        onOk={() => void submitRefund()}
        onCancel={() => setRefundOpen(false)}
      >
        <Alert
          className="modal-alert"
          type="warning"
          showIcon
          message="退款提交后将进入微信支付处理流程，并记录审计日志。"
        />
        <Form form={refundForm} layout="vertical" requiredMark={false}>
          <Form.Item
            name="amountYuan"
            label="退款金额"
            rules={[
              { required: true, message: '请输入退款金额' },
              {
                validator: (_, value: number | undefined) =>
                  value && value > 0 && (!order || value <= order.payableCents / 100)
                    ? Promise.resolve()
                    : Promise.reject(new Error('退款金额须大于 0 且不超过订单实付金额')),
              },
            ]}
          >
            <InputNumber min={0.01} precision={2} prefix="¥" className="full-width" />
          </Form.Item>
          <Form.Item name="reason" label="退款原因" rules={[{ required: true, message: '请填写退款原因' }]}>
            <Input.TextArea rows={3} maxLength={120} showCount placeholder="例如：商品售罄，已与顾客沟通" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="安排门店配送"
        open={courierOpen}
        okText="确认开始配送"
        cancelText="取消"
        confirmLoading={actionMutation.isPending}
        onOk={() => void submitCourier()}
        onCancel={() => setCourierOpen(false)}
      >
        <Alert
          className="modal-alert"
          type="info"
          showIcon
          message="配送信息仅用于履约联系，顾客端会展示脱敏号码。"
        />
        <Form form={courierForm} layout="vertical" requiredMark={false}>
          <Form.Item name="courierName" label="配送员姓名" rules={[{ required: true, message: '请输入配送员姓名' }]}>
            <Input placeholder="例如：林师傅" />
          </Form.Item>
          <Form.Item
            name="courierPhone"
            label="配送员电话"
            rules={[
              { required: true, message: '请输入配送员电话' },
              { pattern: /^1\d{10}$/, message: '请输入有效的中国大陆手机号' },
            ]}
          >
            <Input inputMode="tel" maxLength={11} placeholder="用于配送途中联系" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
