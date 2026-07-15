import { EyeOutlined, SearchOutlined } from '@ant-design/icons';
import { FulfillmentType, OrderStatus, type OrderDetail } from '@xiyi/contracts';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  DatePicker,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import type { Dayjs } from 'dayjs';
import { useState } from 'react';
import { DataState } from '../components/DataState';
import { OrderDetailDrawer } from '../components/OrderDetailDrawer';
import { OrderStatusTag } from '../components/OrderStatusTag';
import { PageHeader } from '../components/PageHeader';
import { adminApi } from '../lib/api';
import { formatDateTime, formatMoney } from '../lib/format';
import { orderStatusMeta } from '../lib/order';
import { useSession } from '../providers/SessionProvider';
import type { OrderFilters } from '../types/admin';

const { RangePicker } = DatePicker;

const statusOptions = Object.values(OrderStatus).map((status) => ({
  value: status,
  label: orderStatusMeta[status].label,
}));

export function OrdersPage(): JSX.Element {
  const { session } = useSession();
  const [keyword, setKeyword] = useState('');
  const [filters, setFilters] = useState<OrderFilters>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [dateRange, setDateRange] = useState<null | [Dayjs | null, Dayjs | null]>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const ordersQuery = useQuery({
    queryKey: ['orders', session?.storeId, filters, page, pageSize],
    queryFn: () => adminApi.listOrders(session!.storeId, { ...filters, page, pageSize }),
    enabled: Boolean(session),
    placeholderData: (previous) => previous,
  });

  const columns: TableColumnsType<OrderDetail> = [
    {
      title: '订单',
      dataIndex: 'orderNumber',
      width: 178,
      fixed: 'left',
      render: (orderNumber: string, order) => (
        <Space direction="vertical" size={1}>
          <Typography.Text strong>#{orderNumber.slice(-6)}</Typography.Text>
          <Typography.Text type="secondary">{formatDateTime(order.createdAt)}</Typography.Text>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (status: OrderStatus) => <OrderStatusTag status={status} />,
    },
    {
      title: '履约',
      dataIndex: 'fulfillmentType',
      width: 94,
      render: (type: FulfillmentType) => (
        <Tag bordered={false} color={type === FulfillmentType.DELIVERY ? 'blue' : 'green'}>
          {type === FulfillmentType.DELIVERY ? '外送' : '自取'}
        </Tag>
      ),
    },
    {
      title: '商品',
      key: 'items',
      width: 280,
      render: (_, order) => (
        <Typography.Text ellipsis={{ tooltip: order.items.map((item) => `${item.name}×${item.quantity}`).join('、') }}>
          {order.items.map((item) => `${item.name}×${item.quantity}`).join('、')}
        </Typography.Text>
      ),
    },
    {
      title: '顾客',
      dataIndex: 'contactName',
      width: 116,
      render: (name: string, order) => (
        <Space direction="vertical" size={0}>
          <span>{name}</span>
          <Typography.Text type="secondary">{order.contactPhoneMasked}</Typography.Text>
        </Space>
      ),
    },
    {
      title: '实付',
      dataIndex: 'payableCents',
      width: 110,
      align: 'right',
      render: (value: number) => <strong className="money-text">{formatMoney(value)}</strong>,
    },
    {
      title: '操作',
      key: 'action',
      width: 112,
      fixed: 'right',
      render: (_, order) => (
        <Button type="link" icon={<EyeOutlined />} onClick={() => setSelectedOrderId(order.id)}>
          详情
        </Button>
      ),
    },
  ];

  const applyKeyword = (): void => {
    setPage(1);
    setFilters((current) => ({ ...current, keyword: keyword.trim() || undefined }));
  };

  const updateDateRange = (dates: null | [Dayjs | null, Dayjs | null]): void => {
    setDateRange(dates);
    setPage(1);
    setFilters((current) => ({
      ...current,
      from: dates?.[0]?.startOf('day').toISOString(),
      to: dates?.[1]?.endOf('day').toISOString(),
    }));
  };

  const resetFilters = (): void => {
    setKeyword('');
    setDateRange(null);
    setPage(1);
    setFilters({});
  };

  return (
    <main>
      <PageHeader
        eyebrow="ORDERS · 交易履约"
        title="订单中心"
        description="查询全部订单、核对交易信息，并从详情中安全推进履约。"
        actions={<Button loading={ordersQuery.isFetching} onClick={() => void ordersQuery.refetch()}>刷新订单</Button>}
      />

      <Card className="filter-card" variant="borderless">
        <Space wrap size={[12, 12]}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="订单号、顾客或商品"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onPressEnter={applyKeyword}
            className="order-search"
          />
          <Select
            allowClear
            placeholder="全部状态"
            options={statusOptions}
            value={filters.status}
            onChange={(status) => {
              setPage(1);
              setFilters((current) => ({ ...current, status }));
            }}
            className="filter-select"
          />
          <Select
            allowClear
            placeholder="全部履约方式"
            value={filters.fulfillmentType}
            options={[
              { value: FulfillmentType.DELIVERY, label: '外送' },
              { value: FulfillmentType.PICKUP, label: '到店自取' },
            ]}
            onChange={(fulfillmentType) => {
              setPage(1);
              setFilters((current) => ({ ...current, fulfillmentType }));
            }}
            className="filter-select"
          />
          <RangePicker value={dateRange} onChange={updateDateRange} />
          <Button type="primary" onClick={applyKeyword}>查询</Button>
          <Button type="text" onClick={resetFilters}>重置</Button>
        </Space>
      </Card>

      <Card className="table-card" variant="borderless">
        <DataState
          loading={ordersQuery.isLoading}
          error={ordersQuery.error}
          empty={!ordersQuery.data?.total}
          emptyTitle="没有匹配的订单"
          emptyDescription="试试调整筛选条件，或等待新订单进入。"
          onRetry={() => void ordersQuery.refetch()}
        >
          <Table
            rowKey="id"
            columns={columns}
            dataSource={ordersQuery.data?.items}
            loading={ordersQuery.isFetching}
            pagination={{
              current: page,
              pageSize,
              total: ordersQuery.data?.total ?? 0,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (total) => `共 ${total} 单`,
              onChange: (nextPage, nextPageSize) => {
                setPage(nextPageSize === pageSize ? nextPage : 1);
                setPageSize(nextPageSize);
              },
            }}
            scroll={{ x: 1080 }}
          />
        </DataState>
      </Card>

      <OrderDetailDrawer
        orderId={selectedOrderId}
        open={Boolean(selectedOrderId)}
        onClose={() => setSelectedOrderId(null)}
      />
    </main>
  );
}
