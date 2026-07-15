import { CheckOutlined } from '@ant-design/icons';
import { Button, InputNumber, Space } from 'antd';
import { useState } from 'react';

interface StockControlProps {
  value: number;
  loading: boolean;
  onSave: (value: number) => void;
}

export function StockControl({ value, loading, onSave }: StockControlProps): JSX.Element {
  const [draft, setDraft] = useState(value);
  const changed = draft !== value;

  return (
    <Space.Compact>
      <InputNumber
        aria-label="可售库存"
        min={0}
        precision={0}
        value={draft}
        onChange={(nextValue) => setDraft(nextValue ?? 0)}
        className="stock-input"
      />
      <Button
        aria-label="保存库存"
        icon={<CheckOutlined />}
        disabled={!changed}
        loading={loading}
        onClick={() => onSave(draft)}
      />
    </Space.Compact>
  );
}
