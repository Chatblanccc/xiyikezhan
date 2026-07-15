import { LockOutlined } from '@ant-design/icons';
import { StaffRole } from '@xiyi/contracts';
import { Alert, Space, Tabs, Typography } from 'antd';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BrandLockup } from '../components/BrandLockup';
import { CredentialLoginForm } from '../components/CredentialLoginForm';
import { IdentityCard } from '../components/IdentityCard';
import { apiMode, usesMockData } from '../lib/api';
import { useSession } from '../providers/SessionProvider';

export function LoginPage(): JSX.Element {
  const { session, signInAs } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  if (session) return <Navigate to="/dashboard" replace />;

  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const selectIdentity = (role: StaffRole): void => {
    signInAs(role);
    navigate(from, { replace: true });
  };

  return (
    <main className="login-page">
      <section className="login-page__intro">
        <BrandLockup />
        <span className="login-page__eyebrow">一笼手作 · 一席烟火</span>
        <Typography.Title>把每一笼热气，<br />稳稳送到客人手中。</Typography.Title>
        <Typography.Paragraph>
          从接单、制作到配送，门店当下最重要的事都汇聚在一个工作台。
        </Typography.Paragraph>
        <div className="login-page__illustration" aria-hidden="true">
          <span className="steam steam--one" />
          <span className="steam steam--two" />
          <span className="steam steam--three" />
          <span className="steamer" />
        </div>
      </section>
      <section className="login-page__panel" aria-labelledby="login-title">
        <Space direction="vertical" size={6}>
          <span className="login-page__eyebrow">开发与验收入口</span>
          <Typography.Title id="login-title" level={2}>选择工作身份</Typography.Title>
          <Typography.Paragraph>正式环境将由企业身份认证和服务端权限校验接管。</Typography.Paragraph>
        </Space>
        <Tabs
          defaultActiveKey="account"
          items={[
            {
              key: 'account',
              label: '账号登录',
              children: <CredentialLoginForm onSuccess={() => navigate(from, { replace: true })} />,
            },
            ...(usesMockData
              ? [
                  {
                    key: 'development',
                    label: '开发身份',
                    children: (
                      <div className="identity-grid">
                        <IdentityCard
                          role={StaffRole.ADMIN}
                          name="林知远"
                          description="可处理退款、员工权限、配送区域与系统配置。"
                          onSelect={selectIdentity}
                        />
                        <IdentityCard
                          role={StaffRole.STORE_OPERATOR}
                          name="顾清禾"
                          description="可接单、制作、出餐、配送并维护日常库存。"
                          onSelect={selectIdentity}
                        />
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
        <Alert
          icon={<LockOutlined />}
          type="info"
          showIcon
          message={`当前数据源：${apiMode}`}
          description="开发身份不包含真实账号或生产凭证。"
        />
      </section>
    </main>
  );
}
