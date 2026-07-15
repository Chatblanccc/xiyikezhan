import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { App, Button, Form, Input } from 'antd';
import { useState } from 'react';
import { useSession } from '../providers/SessionProvider';
import type { LoginCredentials } from '../types/admin';

interface CredentialLoginFormProps {
  onSuccess: () => void;
}

export function CredentialLoginForm({ onSuccess }: CredentialLoginFormProps): JSX.Element {
  const [submitting, setSubmitting] = useState(false);
  const { message } = App.useApp();
  const { signIn } = useSession();

  const submit = async (values: LoginCredentials): Promise<void> => {
    setSubmitting(true);
    try {
      await signIn(values);
      onSuccess();
    } catch (error) {
      void message.error(error instanceof Error ? error.message : '登录失败，请稍后重试。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Form<LoginCredentials>
      className="credential-form"
      layout="vertical"
      requiredMark={false}
      onFinish={(values) => void submit(values)}
    >
      <Form.Item name="username" label="账号" rules={[{ required: true, message: '请输入账号' }]}>
        <Input prefix={<UserOutlined />} autoComplete="username" placeholder="请输入运营账号" />
      </Form.Item>
      <Form.Item
        name="password"
        label="密码"
        rules={[
          { required: true, message: '请输入密码' },
          { min: 8, message: '密码至少 8 位' },
        ]}
      >
        <Input.Password prefix={<LockOutlined />} autoComplete="current-password" placeholder="请输入密码" />
      </Form.Item>
      <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
        安全登录
      </Button>
    </Form>
  );
}
