import { SafetyCertificateOutlined, ShopOutlined } from '@ant-design/icons';
import { StaffRole } from '@xiyi/contracts';
import { Button, Card, Tag, Typography } from 'antd';

interface IdentityCardProps {
  role: StaffRole;
  name: string;
  description: string;
  onSelect: (role: StaffRole) => void;
}

export function IdentityCard({ role, name, description, onSelect }: IdentityCardProps): JSX.Element {
  const isAdmin = role === StaffRole.ADMIN;
  return (
    <Card className="identity-card" hoverable>
      <div className={`identity-card__icon identity-card__icon--${isAdmin ? 'admin' : 'operator'}`}>
        {isAdmin ? <SafetyCertificateOutlined /> : <ShopOutlined />}
      </div>
      <Tag bordered={false} color={isAdmin ? 'gold' : 'green'}>
        {isAdmin ? '管理员' : '门店操作员'}
      </Tag>
      <Typography.Title level={4}>{name}</Typography.Title>
      <Typography.Paragraph>{description}</Typography.Paragraph>
      <Button type={isAdmin ? 'primary' : 'default'} block onClick={() => onSelect(role)}>
        使用此身份进入
      </Button>
    </Card>
  );
}
