import {
  LogoutOutlined,
  MenuOutlined,
  ReloadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { StaffRole } from '@xiyi/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Badge, Button, Drawer, Dropdown, Layout, Space, Tag, Tooltip, Typography } from 'antd';
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { adminApi, apiMode } from '../lib/api';
import { useSession } from '../providers/SessionProvider';
import { BrandLockup } from './BrandLockup';
import { NavigationMenu } from './NavigationMenu';

const { Header, Sider, Content } = Layout;

export function AppShell(): JSX.Element {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const queryClient = useQueryClient();
  const { session, signOut } = useSession();
  const storeQuery = useQuery({
    queryKey: ['store-config', session?.storeId],
    queryFn: () => adminApi.getStoreConfig(session!.storeId),
    enabled: Boolean(session),
  });

  return (
    <Layout className="app-shell">
      <Sider className="app-sider" width={232} breakpoint="lg" collapsedWidth={0} trigger={null}>
        <BrandLockup />
        <nav aria-label="主要功能">
          <NavigationMenu />
        </nav>
        <div className="app-sider__footer">
          <Badge status="success" text={<span>工作台已就绪</span>} />
          <small>{apiMode}</small>
        </div>
      </Sider>

      <Drawer
        className="mobile-navigation"
        placement="left"
        width={272}
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        closeIcon={false}
        styles={{ body: { padding: 0, background: '#173D32' } }}
      >
        <BrandLockup />
        <NavigationMenu onNavigate={() => setMobileMenuOpen(false)} />
      </Drawer>

      <Layout>
        <Header className="app-header">
          <Space size="middle">
            <Button
              className="mobile-menu-button"
              type="text"
              icon={<MenuOutlined />}
              aria-label="打开导航"
              onClick={() => setMobileMenuOpen(true)}
            />
            <div>
              <Typography.Text strong>{session?.storeName}</Typography.Text>
              <div className="app-header__subline">
                <Badge
                  status={storeQuery.data?.isOpen ? 'processing' : 'default'}
                  text={storeQuery.data ? (storeQuery.data.isOpen ? '营业中' : '已打烊') : '状态同步中'}
                />
              </div>
            </div>
          </Space>
          <Space size="middle">
            <Tooltip title="刷新全部数据">
              <Button
                type="text"
                icon={<ReloadOutlined />}
                aria-label="刷新全部数据"
                onClick={() => void queryClient.invalidateQueries()}
              />
            </Tooltip>
            <Dropdown
              menu={{
                items: [
                  { key: 'identity', icon: <UserOutlined />, label: session?.name, disabled: true },
                  { type: 'divider' },
                  { key: 'logout', icon: <LogoutOutlined />, label: '退出开发身份', danger: true },
                ],
                onClick: ({ key }) => {
                  if (key === 'logout') signOut();
                },
              }}
              trigger={['click']}
            >
              <Button type="text" className="profile-button">
                <Avatar size={30} style={{ backgroundColor: session?.avatarColor }}>
                  {session?.name.slice(0, 1)}
                </Avatar>
                <span className="profile-button__name">{session?.name}</span>
                <Tag bordered={false} color={session?.role === StaffRole.ADMIN ? 'gold' : 'default'}>
                  {session?.role === StaffRole.ADMIN ? '管理员' : '操作员'}
                </Tag>
              </Button>
            </Dropdown>
          </Space>
        </Header>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
