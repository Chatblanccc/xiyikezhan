import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CoffeeOutlined,
  RocketOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Col, Row, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { DataState } from '../components/DataState';
import { MetricCard } from '../components/MetricCard';
import { OrderBoard } from '../components/OrderBoard';
import { OrderDetailDrawer } from '../components/OrderDetailDrawer';
import { PageHeader } from '../components/PageHeader';
import { adminApi } from '../lib/api';
import { formatMoney, formatTime } from '../lib/format';
import { useSession } from '../providers/SessionProvider';

export function DashboardPage(): JSX.Element {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const { session } = useSession();
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', session?.storeId],
    queryFn: () => adminApi.getDashboard(session!.storeId),
    enabled: Boolean(session),
    refetchInterval: 15_000,
  });

  const snapshot = dashboardQuery.data;

  return (
    <main>
      <PageHeader
        eyebrow="TODAY · 今日运营"
        title="实时订单看板"
        description="先处理待接单，再关注制作与配送。看板每 15 秒同步最近 100 单查询窗口。"
        actions={
          <Space>
            {snapshot ? <Tag color="green">更新于 {formatTime(snapshot.updatedAt)}</Tag> : null}
            <Button loading={dashboardQuery.isFetching} onClick={() => void dashboardQuery.refetch()}>
              立即同步
            </Button>
          </Space>
        }
      />

      <DataState
        loading={dashboardQuery.isLoading}
        error={dashboardQuery.error}
        onRetry={() => void dashboardQuery.refetch()}
      >
        {snapshot ? (
          <>
            <Row gutter={[16, 16]} className="metrics-grid">
              <Col xs={12} md={8} xl={4}>
                <MetricCard label="窗口内待接单" value={snapshot.metrics.pendingAcceptance} suffix="单" icon={<ClockCircleOutlined />} tone="red" />
              </Col>
              <Col xs={12} md={8} xl={4}>
                <MetricCard label="窗口内制作中" value={snapshot.metrics.preparing} suffix="单" icon={<CoffeeOutlined />} tone="gold" />
              </Col>
              <Col xs={12} md={8} xl={4}>
                <MetricCard label="窗口内配送中" value={snapshot.metrics.delivering} suffix="单" icon={<RocketOutlined />} />
              </Col>
              <Col xs={12} md={8} xl={4}>
                <MetricCard label="窗口内今日完成" value={snapshot.metrics.completedToday} suffix="单" icon={<CheckCircleOutlined />} tone="ink" />
              </Col>
              <Col xs={24} md={16} xl={8}>
                <MetricCard
                  label="当前查询窗口实收"
                  value={formatMoney(snapshot.metrics.revenueTodayCents)}
                  icon={<WalletOutlined />}
                  trend={{ direction: 'up', label: snapshot.scopeLabel }}
                />
              </Col>
            </Row>

            <Card className="board-section" variant="borderless">
              <div className="section-heading">
                <div>
                  <Typography.Title level={4}>履约工作流</Typography.Title>
                  <Typography.Text type="secondary">点击订单卡查看详情并推进状态 · {snapshot.scopeLabel}</Typography.Text>
                </div>
                <span className="live-indicator"><i /> 实时同步中</span>
              </div>
              <OrderBoard orders={snapshot.orders} onOpenOrder={setSelectedOrderId} />
            </Card>
          </>
        ) : null}
      </DataState>

      <OrderDetailDrawer
        orderId={selectedOrderId}
        open={Boolean(selectedOrderId)}
        onClose={() => setSelectedOrderId(null)}
      />
    </main>
  );
}
