import {
  AppstoreOutlined,
  ExclamationCircleOutlined,
  PictureOutlined,
  PlusOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { asMoneyCents } from '@xiyi/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Avatar,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import { useMemo, useState } from 'react';
import { DataState } from '../components/DataState';
import { MetricCard } from '../components/MetricCard';
import { PageHeader } from '../components/PageHeader';
import { StockControl } from '../components/StockControl';
import { adminApi } from '../lib/api';
import { formatDateTime, formatMoney } from '../lib/format';
import { useSession } from '../providers/SessionProvider';
import type { ProductCreateInput, ProductInventoryRecord, ProductUpdate } from '../types/admin';

interface ProductFormValues {
  categoryId: string;
  name: string;
  description: string;
  story: string;
  unitLabel: string;
  imageUrl: string;
  unitPriceYuan: number;
  stockQuantity: number;
  isFeatured: boolean;
  active: boolean;
}

export function ProductsPage(): JSX.Element {
  const { session } = useSession();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<string>();
  const [createOpen, setCreateOpen] = useState(false);
  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null);
  const [createForm] = Form.useForm<ProductFormValues>();

  const productsQuery = useQuery({
    queryKey: ['products', session?.storeId],
    queryFn: () => adminApi.getProducts(session!.storeId),
    enabled: Boolean(session),
  });
  const catalogQuery = useQuery({
    queryKey: ['catalog', session?.storeId],
    queryFn: () => adminApi.getCatalog(session!.storeId),
    enabled: Boolean(session),
  });

  const updateMutation = useMutation({
    mutationFn: ({ productId, input }: { productId: string; input: ProductUpdate }) =>
      adminApi.updateProduct(productId, input),
    onMutate: ({ productId }) => setUpdatingProductId(productId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
      void message.success('商品信息已更新');
    },
    onError: (error: Error) => void message.error(error.message),
    onSettled: () => setUpdatingProductId(null),
  });

  const createMutation = useMutation({
    mutationFn: (input: ProductCreateInput) => adminApi.createProduct(session!.storeId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['catalog'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
      setCreateOpen(false);
      createForm.resetFields();
      void message.success('商品、默认 SKU 与初始库存已创建');
    },
    onError: (error: Error) => void message.error(error.message),
  });

  const products = productsQuery.data ?? [];
  const categories = useMemo(
    () => [...new Set(products.map((product) => product.categoryName))].map((name) => ({ value: name, label: name })),
    [products],
  );
  const categoryOptions = useMemo(
    () => [...new Map([
      ...(catalogQuery.data?.categories.map((item) => [item.id, item.name] as const) ?? []),
      ...products.map((product) => [product.categoryId, product.categoryName] as const),
    ]).entries()]
      .map(([value, label]) => ({ value, label })),
    [catalogQuery.data?.categories, products],
  );
  const filteredProducts = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    return products.filter(
      (product) =>
        (!category || product.categoryName === category) &&
        (!normalizedKeyword || product.name.toLowerCase().includes(normalizedKeyword)),
    );
  }, [category, keyword, products]);

  const lowStockCount = products.filter(
    (product) => product.isAvailable && product.availableQuantity > 0 && product.availableQuantity <= 10,
  ).length;
  const unavailableCount = products.filter((product) => !product.isAvailable || product.availableQuantity === 0).length;

  const openCreateProduct = (): void => {
    createForm.resetFields();
    createForm.setFieldsValue({
      categoryId: categoryOptions[0]?.value,
      description: '',
      story: '',
      unitLabel: '个',
      stockQuantity: 0,
      isFeatured: false,
      active: true,
    });
    setCreateOpen(true);
  };

  const submitCreateProduct = async (): Promise<void> => {
    const values = await createForm.validateFields();
    createMutation.mutate({
      categoryId: values.categoryId,
      name: values.name.trim(),
      description: values.description.trim(),
      story: values.story.trim(),
      unitLabel: values.unitLabel.trim(),
      imageUrl: values.imageUrl.trim(),
      unitPriceCents: asMoneyCents(Math.round(values.unitPriceYuan * 100)),
      stockQuantity: values.stockQuantity,
      isFeatured: values.isFeatured,
      active: values.active,
    });
  };

  const columns: TableColumnsType<ProductInventoryRecord> = [
    {
      title: '商品',
      key: 'product',
      width: 280,
      fixed: 'left',
      render: (_, product) => (
        <Space>
          <Avatar shape="square" size={48} icon={<PictureOutlined />} className="product-avatar" />
          <Space direction="vertical" size={1}>
            <Typography.Text strong>{product.name}</Typography.Text>
            <Typography.Text type="secondary">{product.categoryName} · {product.unitLabel}</Typography.Text>
          </Space>
        </Space>
      ),
    },
    {
      title: '单价',
      dataIndex: 'unitPriceCents',
      width: 110,
      render: (value: number) => <strong className="money-text">{formatMoney(value)}</strong>,
    },
    {
      title: '可售 / 预留',
      key: 'inventory',
      width: 200,
      render: (_, product) => (
        <Space direction="vertical" size={3}>
          <StockControl
            key={`${product.id}-${product.availableQuantity}`}
            value={product.availableQuantity}
            loading={updatingProductId === product.id}
            onSave={(availableQuantity) =>
              updateMutation.mutate({
                productId: product.id,
                input: { availableQuantity, isAvailable: availableQuantity > 0 },
              })
            }
          />
          <Typography.Text type="secondary">已预留 {product.reservedQuantity}</Typography.Text>
        </Space>
      ),
    },
    {
      title: '库存状态',
      key: 'stockStatus',
      width: 110,
      render: (_, product) =>
        product.availableQuantity === 0 ? (
          <Tag color="red">售罄</Tag>
        ) : product.availableQuantity <= 10 ? (
          <Tag color="orange">库存偏低</Tag>
        ) : (
          <Tag color="green">充足</Tag>
        ),
    },
    {
      title: '上架',
      dataIndex: 'isAvailable',
      width: 86,
      render: (isAvailable: boolean, product) => (
        <Switch
          checked={isAvailable}
          loading={updatingProductId === product.id}
          disabled={!isAvailable && product.availableQuantity === 0}
          onChange={(checked) => updateMutation.mutate({ productId: product.id, input: { isAvailable: checked } })}
        />
      ),
    },
    {
      title: '首页推荐',
      dataIndex: 'isFeatured',
      width: 100,
      render: (isFeatured: boolean, product) => (
        <Switch
          checked={isFeatured}
          loading={updatingProductId === product.id}
          onChange={(checked) => updateMutation.mutate({ productId: product.id, input: { isFeatured: checked } })}
        />
      ),
    },
    {
      title: '最近更新',
      dataIndex: 'updatedAt',
      width: 130,
      render: formatDateTime,
    },
  ];

  return (
    <main>
      <PageHeader
        eyebrow="CATALOG · 每日备货"
        title="商品与库存"
        description="按实际可售数量备货；已锁定给订单的库存单独展示，避免超卖。"
        actions={
          <Space>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!categoryOptions.length}
              onClick={openCreateProduct}
            >
              新增商品
            </Button>
            <Button loading={productsQuery.isFetching} onClick={() => void productsQuery.refetch()}>同步库存</Button>
          </Space>
        }
      />

      <Row gutter={[16, 16]} className="metrics-grid metrics-grid--compact">
        <Col xs={24} sm={8}>
          <MetricCard label="商品总数" value={products.length} suffix="款" icon={<AppstoreOutlined />} />
        </Col>
        <Col xs={12} sm={8}>
          <MetricCard label="库存偏低" value={lowStockCount} suffix="款" icon={<ExclamationCircleOutlined />} tone="gold" />
        </Col>
        <Col xs={12} sm={8}>
          <MetricCard label="售罄 / 下架" value={unavailableCount} suffix="款" icon={<StopOutlined />} tone="red" />
        </Col>
      </Row>

      <Card className="filter-card" variant="borderless">
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="搜索商品名称"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            className="order-search"
          />
          <Select
            allowClear
            placeholder="全部分类"
            options={categories}
            value={category}
            onChange={setCategory}
            className="filter-select"
          />
        </Space>
      </Card>

      <Card className="table-card" variant="borderless">
        <DataState
          loading={productsQuery.isLoading}
          error={productsQuery.error}
          empty={!filteredProducts.length}
          emptyTitle="没有匹配的商品"
          emptyDescription="调整搜索条件，或等待商品资料同步。"
          onRetry={() => void productsQuery.refetch()}
        >
          <Table
            rowKey="id"
            columns={columns}
            dataSource={filteredProducts}
            pagination={false}
            scroll={{ x: 1060 }}
          />
        </DataState>
      </Card>

      <Modal
        title="新增商品"
        open={createOpen}
        okText="创建商品"
        cancelText="取消"
        width={680}
        confirmLoading={createMutation.isPending}
        onOk={() => void submitCreateProduct()}
        onCancel={() => setCreateOpen(false)}
      >
        <Typography.Paragraph type="secondary">
          创建时会同时生成一个默认 SKU；数量按单个计价，初始库存用于当天可售数量。
        </Typography.Paragraph>
        <Form form={createForm} layout="vertical" requiredMark={false}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="categoryId" label="商品分类" rules={[{ required: true, message: '请选择商品分类' }]}>
                <Select options={categoryOptions} placeholder="选择已有分类" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="name" label="商品名称" rules={[{ required: true, whitespace: true, message: '请输入商品名称' }]}>
                <Input maxLength={80} showCount placeholder="例如：鲜肉灌汤包" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={12} md={8}>
              <Form.Item name="unitPriceYuan" label="单价" rules={[{ required: true, message: '请输入单价' }]}>
                <InputNumber min={0} precision={2} prefix="¥" className="full-width" />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item name="stockQuantity" label="初始库存" rules={[{ required: true, message: '请输入初始库存' }]}>
                <InputNumber min={0} precision={0} className="full-width" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="unitLabel" label="计价单位" rules={[{ required: true, whitespace: true, message: '请输入计价单位' }]}>
                <Input maxLength={12} placeholder="个" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="imageUrl"
            label="商品图片 CDN 地址"
            rules={[
              { required: true, message: '请输入商品图片地址' },
              { type: 'url', message: '请输入完整的图片 URL' },
              { pattern: /^https:\/\//, message: '生产商品图片必须使用 HTTPS CDN 地址' },
            ]}
          >
            <Input placeholder="https://cdn.example.com/products/product-name.webp" />
          </Form.Item>
          <Form.Item name="description" label="商品短描述" rules={[{ required: true, whitespace: true, message: '请输入商品描述' }]}>
            <Input.TextArea rows={2} maxLength={500} showCount />
          </Form.Item>
          <Form.Item name="story" label="商品故事（可选）">
            <Input.TextArea rows={3} maxLength={2000} showCount />
          </Form.Item>
          <Space size="large" wrap>
            <Form.Item name="active" label="立即上架" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="isFeatured" label="首页推荐" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </main>
  );
}
