import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import { Card, Statistic, Tag } from 'antd';
import type { ReactNode } from 'react';

interface MetricCardProps {
  label: string;
  value: string | number;
  suffix?: ReactNode;
  icon: ReactNode;
  tone?: 'green' | 'red' | 'gold' | 'ink';
  trend?: { direction: 'up' | 'down'; label: string };
}

export function MetricCard({
  label,
  value,
  suffix,
  icon,
  tone = 'green',
  trend,
}: MetricCardProps): JSX.Element {
  return (
    <Card className={`metric-card metric-card--${tone}`} variant="borderless">
      <div className="metric-card__header">
        <span>{label}</span>
        <span className="metric-card__icon" aria-hidden="true">{icon}</span>
      </div>
      <Statistic value={value} suffix={suffix} />
      {trend ? (
        <Tag bordered={false} color={trend.direction === 'up' ? 'green' : 'default'}>
          {trend.direction === 'up' ? <ArrowUpOutlined /> : <ArrowDownOutlined />} {trend.label}
        </Tag>
      ) : null}
    </Card>
  );
}
