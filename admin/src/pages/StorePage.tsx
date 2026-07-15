import {
  ClockCircleOutlined,
  EditOutlined,
  EnvironmentOutlined,
  NotificationOutlined,
  PlusOutlined,
  ShopOutlined,
} from '@ant-design/icons';
import { StaffRole, asMoneyCents } from '@xiyi/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { DataState } from '../components/DataState';
import { PageHeader } from '../components/PageHeader';
import { adminApi } from '../lib/api';
import { formatMoney } from '../lib/format';
import { useSession } from '../providers/SessionProvider';
import type { DeliveryArea, DeliveryAreaInput, StoreConfig } from '../types/admin';

interface StoreFormValues {
  name: string;
  addressText: string;
  contactPhone: string;
  businessHours: string;
  estimatedMinutes: number;
  deliveryFeeYuan: number;
  freeDeliveryThresholdYuan?: number;
  promotionEnabled: boolean;
  promotionThresholdYuan: number;
  promotionDiscountYuan: number;
}

interface DeliveryAreaFormValues {
  name: string;
  district: string;
  deliveryFeeYuan: number;
  minimumOrderYuan: number;
  enabled: boolean;
}

export function StorePage(): JSX.Element {
  const { session } = useSession();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<StoreFormValues>();
  const [areaForm] = Form.useForm<DeliveryAreaFormValues>();
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<DeliveryArea | null>(null);
  const canManageSettings = session?.role === StaffRole.ADMIN;

  const storeQuery = useQuery({
    queryKey: ['store-config', session?.storeId],
    queryFn: () => adminApi.getStoreConfig(session!.storeId),
    enabled: Boolean(session),
  });

  const updateMutation = useMutation({
    mutationFn: (config: StoreConfig) => adminApi.updateStoreConfig(config.id, config),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['store-config'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
      void message.success('门店配置已更新');
    },
    onError: (error: Error) => void message.error(error.message),
  });

  const areaMutation = useMutation({
    mutationFn: ({ areaId, input }: { areaId?: string; input: DeliveryAreaInput }) =>
      areaId
        ? adminApi.updateDeliveryArea(session!.storeId, areaId, input)
        : adminApi.createDeliveryArea(session!.storeId, input),
    onSuccess: async (_area, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['store-config'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
      setAreaModalOpen(false);
      setEditingArea(null);
      areaForm.resetFields();
      void message.success(variables.areaId ? '配送区域已更新' : '配送区域已新增');
    },
    onError: (error: Error) => void message.error(error.message),
  });

  useEffect(() => {
    const store = storeQuery.data;
    if (!store) return;
    form.setFieldsValue({
      name: store.name,
      addressText: store.addressText,
      contactPhone: store.contactPhone,
      businessHours: store.businessHours,
      estimatedMinutes: store.estimatedMinutes,
      deliveryFeeYuan: store.deliveryFeeCents / 100,
      freeDeliveryThresholdYuan: store.freeDeliveryThresholdCents !== null
        ? store.freeDeliveryThresholdCents / 100
        : undefined,
      promotionEnabled: store.promotion.enabled,
      promotionThresholdYuan: store.promotion.thresholdCents / 100,
      promotionDiscountYuan: store.promotion.discountCents / 100,
    });
  }, [form, storeQuery.data]);

  const updateOperationalStatus = (patch: Pick<StoreConfig, 'isOpen'> | Pick<StoreConfig, 'acceptingOrders'>): void => {
    const store = storeQuery.data;
    if (!store || !canManageSettings) return;
    updateMutation.mutate({ ...store, ...patch });
  };

  const submitSettings = async (): Promise<void> => {
    const store = storeQuery.data;
    if (!store || !canManageSettings) return;
    const values = await form.validateFields();
    updateMutation.mutate({
      ...store,
      name: values.name,
      addressText: values.addressText,
      contactPhone: values.contactPhone,
      businessHours: values.businessHours,
      estimatedMinutes: values.estimatedMinutes,
      deliveryFeeCents: asMoneyCents(Math.round(values.deliveryFeeYuan * 100)),
      freeDeliveryThresholdCents: values.freeDeliveryThresholdYuan !== undefined
        ? asMoneyCents(Math.round(values.freeDeliveryThresholdYuan * 100))
        : null,
      promotion: {
        enabled: values.promotionEnabled,
        thresholdCents: asMoneyCents(Math.round(values.promotionThresholdYuan * 100)),
        discountCents: asMoneyCents(Math.round(values.promotionDiscountYuan * 100)),
      },
    });
  };

  const toggleArea = (areaId: string, enabled: boolean): void => {
    const store = storeQuery.data;
    if (!store || !canManageSettings) return;
    const area = store.deliveryAreas.find((item) => item.id === areaId);
    if (!area) return;
    areaMutation.mutate({
      areaId,
      input: {
        name: area.name,
        district: area.district,
        deliveryFeeCents: area.deliveryFeeCents,
        minimumOrderCents: area.minimumOrderCents,
        enabled,
      },
    });
  };

  const openCreateArea = (): void => {
    const store = storeQuery.data;
    if (!store || !canManageSettings) return;
    setEditingArea(null);
    areaForm.resetFields();
    areaForm.setFieldsValue({
      deliveryFeeYuan: store.deliveryFeeCents / 100,
      minimumOrderYuan: 0,
      enabled: true,
    });
    setAreaModalOpen(true);
  };

  const openEditArea = (area: DeliveryArea): void => {
    if (!canManageSettings) return;
    setEditingArea(area);
    areaForm.setFieldsValue({
      name: area.name,
      district: area.district,
      deliveryFeeYuan: area.deliveryFeeCents / 100,
      minimumOrderYuan: area.minimumOrderCents / 100,
      enabled: area.enabled,
    });
    setAreaModalOpen(true);
  };

  const submitDeliveryArea = async (): Promise<void> => {
    const values = await areaForm.validateFields();
    areaMutation.mutate({
      areaId: editingArea?.id,
      input: {
        name: values.name.trim(),
        district: values.district.trim(),
        deliveryFeeCents: asMoneyCents(Math.round(values.deliveryFeeYuan * 100)),
        minimumOrderCents: asMoneyCents(Math.round(values.minimumOrderYuan * 100)),
        enabled: values.enabled,
      },
    });
  };

  return (
    <main>
      <PageHeader
        eyebrow="STORE · 营业与履约"
        title="门店配置"
        description="营业开关对顾客端即时生效；配送与优惠规则仅管理员可修改。"
        actions={
          canManageSettings ? (
            <Button type="primary" loading={updateMutation.isPending} onClick={() => void submitSettings()}>
              保存全部配置
            </Button>
          ) : (
            <Tag color="default">操作员只读</Tag>
          )
        }
      />

      <DataState
        loading={storeQuery.isLoading}
        error={storeQuery.error}
        onRetry={() => void storeQuery.refetch()}
      >
        {storeQuery.data ? (
          <>
            <Row gutter={[16, 16]} className="store-switches">
              <Col xs={24} md={12}>
                <Card variant="borderless" className={`store-switch-card ${storeQuery.data.isOpen ? 'is-active' : ''}`}>
                  <div className="store-switch-card__icon"><ShopOutlined /></div>
                  <div>
                    <Typography.Title level={4}>门店营业</Typography.Title>
                    <Typography.Text type="secondary">关闭后顾客仍可浏览，但不能提交新订单。</Typography.Text>
                  </div>
                  <Switch
                    checked={storeQuery.data.isOpen}
                    disabled={!canManageSettings}
                    loading={updateMutation.isPending}
                    checkedChildren="营业"
                    unCheckedChildren="打烊"
                    onChange={(isOpen) => updateOperationalStatus({ isOpen })}
                  />
                </Card>
              </Col>
              <Col xs={24} md={12}>
                <Card variant="borderless" className={`store-switch-card ${storeQuery.data.acceptingOrders ? 'is-active' : ''}`}>
                  <div className="store-switch-card__icon"><NotificationOutlined /></div>
                  <div>
                    <Typography.Title level={4}>接受新订单</Typography.Title>
                    <Typography.Text type="secondary">临时停单不影响已经支付的订单继续履约。</Typography.Text>
                  </div>
                  <Switch
                    checked={storeQuery.data.acceptingOrders}
                    disabled={!canManageSettings || !storeQuery.data.isOpen}
                    loading={updateMutation.isPending}
                    checkedChildren="接单"
                    unCheckedChildren="停单"
                    onChange={(acceptingOrders) => updateOperationalStatus({ acceptingOrders })}
                  />
                </Card>
              </Col>
            </Row>

            {!canManageSettings ? (
              <Alert
                className="permission-alert"
                type="info"
                showIcon
                message="门店营业、配送与优惠配置仅管理员可修改"
                description="操作员可查看当前规则；需要调整时请联系管理员，所有变更都会进入审计日志。"
              />
            ) : null}

            <Row gutter={[16, 16]}>
              <Col xs={24} xl={14}>
                <Card variant="borderless" className="settings-card" title="基础与配送配置">
                  <Form form={form} layout="vertical" disabled={!canManageSettings} requiredMark={false}>
                    <Form.Item name="name" label="门店名称" rules={[{ required: true, message: '请输入门店名称' }]}>
                      <Input prefix={<EnvironmentOutlined />} />
                    </Form.Item>
                    <Form.Item name="addressText" label="门店地址" rules={[{ required: true, whitespace: true, message: '请输入门店地址' }]}>
                      <Input maxLength={255} placeholder="顾客端展示的完整到店地址" />
                    </Form.Item>
                    <Row gutter={16}>
                      <Col xs={24} md={12}>
                        <Form.Item
                          name="contactPhone"
                          label="门店联系电话"
                          rules={[
                            { required: true, message: '请输入门店联系电话' },
                            { pattern: /^(?:1\d{10}|0\d{2,3}-?\d{7,8})$/, message: '请输入有效的手机号或座机号' },
                          ]}
                        >
                          <Input inputMode="tel" maxLength={32} placeholder="0755-88886666" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item name="businessHours" label="营业时间" rules={[{ required: true, whitespace: true, message: '请输入营业时间' }]}>
                          <Input maxLength={80} placeholder="05:30–13:30" />
                        </Form.Item>
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      <Col xs={12} md={8}>
                        <Form.Item name="estimatedMinutes" label="预计送达（分钟）" rules={[{ required: true }]}>
                          <InputNumber min={10} max={180} prefix={<ClockCircleOutlined />} className="full-width" />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={8}>
                        <Form.Item name="deliveryFeeYuan" label="基础配送费" rules={[{ required: true }]}>
                          <InputNumber min={0} precision={2} prefix="¥" className="full-width" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item name="freeDeliveryThresholdYuan" label="免配送费门槛">
                          <InputNumber min={0} precision={2} prefix="¥" className="full-width" />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Divider orientation="left">门店满减</Divider>
                    <Form.Item name="promotionEnabled" label="启用满减" valuePropName="checked">
                      <Switch />
                    </Form.Item>
                    <Row gutter={16}>
                      <Col xs={12}>
                        <Form.Item name="promotionThresholdYuan" label="订单满" rules={[{ required: true }]}>
                          <InputNumber min={0.01} precision={2} prefix="¥" className="full-width" />
                        </Form.Item>
                      </Col>
                      <Col xs={12}>
                        <Form.Item name="promotionDiscountYuan" label="立减" rules={[{ required: true }]}>
                          <InputNumber min={0.01} precision={2} prefix="¥" className="full-width" />
                        </Form.Item>
                      </Col>
                    </Row>
                  </Form>
                </Card>
              </Col>

              <Col xs={24} xl={10}>
                <Card
                  variant="borderless"
                  className="settings-card"
                  title="配送区域"
                  extra={canManageSettings ? (
                    <Button type="link" icon={<PlusOutlined />} onClick={openCreateArea}>新增区域</Button>
                  ) : null}
                >
                  <Space direction="vertical" size={12} className="full-width">
                    {storeQuery.data.deliveryAreas.map((area) => (
                      <article className="delivery-area" key={area.id}>
                        <div className="delivery-area__header">
                          <span>
                            <strong>{area.name}</strong>
                            <small>{area.description}</small>
                          </span>
                          <Switch
                            checked={area.enabled}
                            disabled={!canManageSettings}
                            loading={areaMutation.isPending && areaMutation.variables?.areaId === area.id}
                            onChange={(enabled) => toggleArea(area.id, enabled)}
                          />
                        </div>
                        <div className="delivery-area__meta">
                          <span>配送费 <b>{formatMoney(area.deliveryFeeCents)}</b></span>
                          <span>起送 <b>{formatMoney(area.minimumOrderCents)}</b></span>
                          {canManageSettings ? (
                            <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEditArea(area)}>
                              编辑
                            </Button>
                          ) : null}
                        </div>
                      </article>
                    ))}
                    {!storeQuery.data.deliveryAreas.length ? (
                      <Typography.Text type="secondary">尚未配置配送区域。</Typography.Text>
                    ) : null}
                  </Space>
                  <Alert
                    type="warning"
                    showIcon
                    message="配送范围必须由服务端校验"
                    description="这里的文字描述仅供运营识别，实际下单以地址围栏判断为准。"
                  />
                </Card>
              </Col>
            </Row>

            <Modal
              title={editingArea ? '编辑配送区域' : '新增配送区域'}
              open={areaModalOpen}
              okText={editingArea ? '保存区域' : '创建区域'}
              cancelText="取消"
              confirmLoading={areaMutation.isPending}
              onOk={() => void submitDeliveryArea()}
              onCancel={() => {
                setAreaModalOpen(false);
                setEditingArea(null);
              }}
            >
              <Form form={areaForm} layout="vertical" requiredMark={false}>
                <Form.Item name="name" label="区域名称" rules={[{ required: true, whitespace: true, message: '请输入区域名称' }]}>
                  <Input maxLength={80} placeholder="例如：科技园片区" />
                </Form.Item>
                <Form.Item name="district" label="行政区 / 地址规则" rules={[{ required: true, whitespace: true, message: '请输入行政区或地址关键词' }]}>
                  <Input maxLength={80} placeholder="例如：南山区科技园" />
                </Form.Item>
                <Row gutter={16}>
                  <Col xs={12}>
                    <Form.Item
                      name="deliveryFeeYuan"
                      label="区域基础配送费"
                      rules={[
                        { required: true, message: '请输入配送费' },
                        {
                          validator: (_, value: number | undefined) => {
                            const baseFee = (storeQuery.data?.deliveryFeeCents ?? 0) / 100;
                            return value !== undefined && value >= baseFee
                              ? Promise.resolve()
                              : Promise.reject(new Error(`不能低于门店基础配送费 ¥${baseFee.toFixed(2)}`));
                          },
                        },
                      ]}
                    >
                      <InputNumber min={(storeQuery.data?.deliveryFeeCents ?? 0) / 100} precision={2} prefix="¥" className="full-width" />
                    </Form.Item>
                  </Col>
                  <Col xs={12}>
                    <Form.Item name="minimumOrderYuan" label="起送价" rules={[{ required: true, message: '请输入起送价' }]}>
                      <InputNumber min={0} precision={2} prefix="¥" className="full-width" />
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item name="enabled" label="启用状态" valuePropName="checked">
                  <Switch checkedChildren="启用" unCheckedChildren="停用" />
                </Form.Item>
              </Form>
            </Modal>
          </>
        ) : null}
      </DataState>
    </main>
  );
}
