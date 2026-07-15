import {
  AppstoreOutlined,
  AuditOutlined,
  HomeOutlined,
  ShopOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { StaffRole } from '@xiyi/contracts';
import { Menu, type MenuProps } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../providers/SessionProvider';

const baseItems: MenuProps['items'] = [
  { key: '/dashboard', icon: <HomeOutlined />, label: '实时看板' },
  { key: '/orders', icon: <AuditOutlined />, label: '订单中心' },
  { key: '/products', icon: <AppstoreOutlined />, label: '商品与库存' },
  { key: '/store', icon: <ShopOutlined />, label: '门店配置' },
];

const adminItem: NonNullable<MenuProps['items']>[number] = {
  key: '/team',
  icon: <TeamOutlined />,
  label: '员工与审计',
};

interface NavigationMenuProps {
  onNavigate?: () => void;
}

export function NavigationMenu({ onNavigate }: NavigationMenuProps): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const { session } = useSession();
  const items = session?.role === StaffRole.ADMIN ? [...(baseItems ?? []), adminItem] : baseItems;

  const selectedKey = `/${location.pathname.split('/').filter(Boolean)[0] ?? 'dashboard'}`;

  return (
    <Menu
      theme="dark"
      mode="inline"
      selectedKeys={[selectedKey]}
      items={items}
      onClick={({ key }) => {
        navigate(key);
        onNavigate?.();
      }}
    />
  );
}
