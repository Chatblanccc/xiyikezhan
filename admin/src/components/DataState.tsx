import { Alert, Button, Empty, Spin } from 'antd';
import type { PropsWithChildren, ReactNode } from 'react';

interface DataStateProps extends PropsWithChildren {
  loading: boolean;
  error?: Error | null;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  onRetry?: () => void;
  minHeight?: number;
}

export function DataState({
  loading,
  error,
  empty,
  emptyTitle = '暂无数据',
  emptyDescription,
  onRetry,
  minHeight = 260,
  children,
}: DataStateProps): JSX.Element {
  if (loading) {
    return (
      <div className="data-state" style={{ minHeight }} role="status" aria-label="数据加载中">
        <Spin tip="正在同步门店数据…">
          <div className="data-state__spin-space" />
        </Spin>
      </div>
    );
  }

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message="数据加载失败"
        description={error.message || '请检查网络连接后重试。'}
        action={onRetry ? <Button onClick={onRetry}>重新加载</Button> : undefined}
      />
    );
  }

  if (empty) {
    return (
      <div className="data-state" style={{ minHeight }}>
        <Empty description={<><strong>{emptyTitle}</strong>{emptyDescription ? <small>{emptyDescription}</small> : null}</>} />
      </div>
    );
  }

  return <>{children}</>;
}
