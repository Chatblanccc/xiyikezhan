import { PlusOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { StaffRole } from '@xiyi/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Result,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import { useState } from 'react';
import { DataState } from '../components/DataState';
import { PageHeader } from '../components/PageHeader';
import { adminApi } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useSession } from '../providers/SessionProvider';
import type { AuditLog, StaffCreateInput, StaffMember } from '../types/admin';

const roleLabels: Record<StaffRole, string> = {
  [StaffRole.ADMIN]: '管理员',
  [StaffRole.STORE_OPERATOR]: '门店操作员',
};

export function TeamPage(): JSX.Element {
  const { session } = useSession();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm<StaffCreateInput>();

  const staffQuery = useQuery({
    queryKey: ['staff', session?.storeId],
    queryFn: () => adminApi.getStaff(session!.storeId),
    enabled: session?.role === StaffRole.ADMIN,
  });
  const auditQuery = useQuery({
    queryKey: ['audit-logs', session?.storeId],
    queryFn: () => adminApi.getAuditLogs(session!.storeId),
    enabled: session?.role === StaffRole.ADMIN,
  });

  const createMutation = useMutation({
    mutationFn: (input: StaffCreateInput) => adminApi.createStaff(session!.storeId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staff'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
      setCreateOpen(false);
      form.resetFields();
      void message.success('员工账号已创建');
    },
    onError: (error: Error) => void message.error(error.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ staffId, input }: { staffId: string; input: Pick<StaffMember, 'enabled' | 'role'> }) =>
      adminApi.updateStaff(staffId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staff'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
      void message.success('员工权限已更新');
    },
    onError: (error: Error) => void message.error(error.message),
  });

  if (session?.role !== StaffRole.ADMIN) {
    return (
      <Result
        status="403"
        title="仅管理员可访问"
        subTitle="员工权限与审计日志属于敏感信息，请使用管理员身份查看。"
      />
    );
  }

  const staffColumns: TableColumnsType<StaffMember> = [
    {
      title: '员工',
      dataIndex: 'name',
      render: (name: string, member) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{name}</Typography.Text>
          <Typography.Text type="secondary">账号：{member.username}</Typography.Text>
        </Space>
      ),
    },
    {
      title: '角色',
      dataIndex: 'role',
      width: 180,
      render: (role: StaffRole, member) => (
        <Select
          value={role}
          disabled={member.id === session.id}
          options={Object.values(StaffRole).map((value) => ({ value, label: roleLabels[value] }))}
          onChange={(nextRole) =>
            updateMutation.mutate({ staffId: member.id, input: { enabled: member.enabled, role: nextRole } })
          }
          className="role-select"
        />
      ),
    },
    {
      title: '最近活跃',
      dataIndex: 'lastActiveAt',
      render: (value?: string) => (value ? formatDateTime(value) : '尚未登录'),
    },
    {
      title: '账号状态',
      dataIndex: 'enabled',
      width: 120,
      render: (enabled: boolean, member) => (
        <Switch
          checked={enabled}
          disabled={member.id === session.id}
          loading={updateMutation.isPending}
          checkedChildren="启用"
          unCheckedChildren="停用"
          onChange={(nextEnabled) =>
            updateMutation.mutate({ staffId: member.id, input: { enabled: nextEnabled, role: member.role } })
          }
        />
      ),
    },
  ];

  const auditColumns: TableColumnsType<AuditLog> = [
    {
      title: '时间',
      dataIndex: 'createdAt',
      width: 140,
      render: formatDateTime,
    },
    {
      title: '操作者',
      dataIndex: 'actorName',
      width: 140,
      render: (name: string, log) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{name}</Typography.Text>
          <Typography.Text type="secondary">{roleLabels[log.actorRole]}</Typography.Text>
        </Space>
      ),
    },
    {
      title: '操作',
      dataIndex: 'action',
      width: 190,
      render: (action: string) => <Tag bordered={false}>{action}</Tag>,
    },
    { title: '对象', dataIndex: 'resource', width: 190 },
    { title: '详情', dataIndex: 'detail' },
    {
      title: '请求 ID',
      dataIndex: 'requestId',
      width: 150,
      render: (value: string) => <Typography.Text code copyable>{value}</Typography.Text>,
    },
  ];

  return (
    <main>
      <PageHeader
        eyebrow="ACCESS · 权限与追溯"
        title="员工与审计"
        description="只授予完成工作所需的权限；退款、配置和人员变更均可追溯。"
        actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>新增员工</Button>}
      />

      <Card variant="borderless" className="table-card">
        <Tabs
          items={[
            {
              key: 'staff',
              label: '员工账号',
              children: (
                <DataState
                  loading={staffQuery.isLoading}
                  error={staffQuery.error}
                  empty={!staffQuery.data?.length}
                  onRetry={() => void staffQuery.refetch()}
                >
                  <Table rowKey="id" columns={staffColumns} dataSource={staffQuery.data} pagination={false} scroll={{ x: 760 }} />
                </DataState>
              ),
            },
            {
              key: 'audit',
              label: '审计日志',
              children: (
                <DataState
                  loading={auditQuery.isLoading}
                  error={auditQuery.error}
                  empty={!auditQuery.data?.length}
                  onRetry={() => void auditQuery.refetch()}
                >
                  <Table
                    rowKey="id"
                    columns={auditColumns}
                    dataSource={auditQuery.data}
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 1040 }}
                  />
                </DataState>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={<Space><SafetyCertificateOutlined /> 新增员工</Space>}
        open={createOpen}
        okText="创建账号"
        cancelText="取消"
        confirmLoading={createMutation.isPending}
        onCancel={() => setCreateOpen(false)}
        onOk={() => {
          void form.validateFields().then((values) => createMutation.mutate(values));
        }}
      >
        <Form form={form} layout="vertical" requiredMark={false} initialValues={{ role: StaffRole.STORE_OPERATOR }}>
          <Form.Item name="displayName" label="员工姓名" rules={[{ required: true, message: '请输入员工姓名' }]}>
            <Input placeholder="用于操作记录与门店协作" />
          </Form.Item>
          <Form.Item
            name="username"
            label="登录账号"
            rules={[
              { required: true, message: '请输入登录账号' },
              { pattern: /^[a-zA-Z0-9._-]{3,40}$/, message: '使用 3–40 位字母、数字、点、下划线或短横线' },
            ]}
          >
            <Input autoComplete="off" maxLength={40} placeholder="例如：morning.operator" />
          </Form.Item>
          <Form.Item
            name="password"
            label="初始密码"
            rules={[
              { required: true, message: '请输入初始密码' },
              { min: 12, message: '初始密码至少 12 位' },
            ]}
          >
            <Input.Password autoComplete="new-password" maxLength={72} placeholder="至少 12 位，交付员工后及时更换" />
          </Form.Item>
          <Form.Item name="role" label="角色" rules={[{ required: true }]}>
            <Select options={Object.values(StaffRole).map((value) => ({ value, label: roleLabels[value] }))} />
          </Form.Item>
        </Form>
      </Modal>
    </main>
  );
}
