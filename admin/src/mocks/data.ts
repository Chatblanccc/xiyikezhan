import {
  FulfillmentType,
  OrderStatus,
  PaymentStatus,
  StaffRole,
  asMoneyCents,
  type OrderDetail,
  type ProductId,
  type QuoteLine,
  type SkuId,
  type StoreId,
} from '@xiyi/contracts';
import type {
  AuditLog,
  ProductInventoryRecord,
  StaffMember,
  StoreConfig,
} from '../types/admin';

export const mockStoreId = 'store-nanshan' as StoreId;

const isoMinutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const productId = (id: string): ProductId => id as ProductId;
const skuId = (id: string): SkuId => id as SkuId;

export const mockProducts: ProductInventoryRecord[] = [
  {
    id: productId('prod-fresh-pork'),
    storeId: mockStoreId,
    skuId: skuId('sku-fresh-pork-default'),
    categoryId: 'signature',
    categoryName: '招牌鲜包',
    name: '鲜肉灌汤包',
    description: '每日现绞鲜肉，皮薄汤足',
    story: '清晨五点半和面，醒面后现包现蒸。',
    unitLabel: '个',
    unitPriceCents: asMoneyCents(380),
    imageUrl: '',
    monthlySales: 1286,
    isFeatured: true,
    availableQuantity: 48,
    reservedQuantity: 6,
    isAvailable: true,
    updatedAt: isoMinutesAgo(8),
  },
  {
    id: productId('prod-mushroom'),
    storeId: mockStoreId,
    skuId: skuId('sku-mushroom-default'),
    categoryId: 'seasonal',
    categoryName: '时令素包',
    name: '香菇青菜包',
    description: '当季青菜与香菇慢炒',
    story: '当天菜当天择，保留一口清鲜。',
    unitLabel: '个',
    unitPriceCents: asMoneyCents(320),
    imageUrl: '',
    monthlySales: 876,
    isFeatured: true,
    availableQuantity: 31,
    reservedQuantity: 3,
    isAvailable: true,
    updatedAt: isoMinutesAgo(12),
  },
  {
    id: productId('prod-plum-pork'),
    storeId: mockStoreId,
    skuId: skuId('sku-plum-pork-default'),
    categoryId: 'signature',
    categoryName: '招牌鲜包',
    name: '梅干菜肉包',
    description: '绍兴梅干菜，咸香回甘',
    story: '梅干菜反复淘洗慢焖，再与鲜肉同拌。',
    unitLabel: '个',
    unitPriceCents: asMoneyCents(420),
    imageUrl: '',
    monthlySales: 532,
    isFeatured: false,
    availableQuantity: 8,
    reservedQuantity: 2,
    isAvailable: true,
    updatedAt: isoMinutesAgo(25),
  },
  {
    id: productId('prod-brown-sugar'),
    storeId: mockStoreId,
    skuId: skuId('sku-brown-sugar-default'),
    categoryId: 'snack',
    categoryName: '手作点心',
    name: '红糖馒头',
    description: '古法红糖，松软不腻',
    story: '二次醒发后蒸制，红糖香气更清晰。',
    unitLabel: '个',
    unitPriceCents: asMoneyCents(280),
    imageUrl: '',
    monthlySales: 428,
    isFeatured: false,
    availableQuantity: 0,
    reservedQuantity: 0,
    isAvailable: false,
    updatedAt: isoMinutesAgo(42),
  },
  {
    id: productId('prod-soy-milk'),
    storeId: mockStoreId,
    skuId: skuId('sku-soy-milk-default'),
    categoryId: 'drink',
    categoryName: '粥汤饮品',
    name: '现磨原味豆浆',
    description: '非转基因黄豆，当日现磨',
    story: '浸泡一夜的黄豆，清晨现磨现煮。',
    unitLabel: '杯',
    unitPriceCents: asMoneyCents(500),
    imageUrl: '',
    monthlySales: 968,
    isFeatured: true,
    availableQuantity: 22,
    reservedQuantity: 4,
    isAvailable: true,
    updatedAt: isoMinutesAgo(5),
  },
];

function line(productIndex: number, quantity: number): QuoteLine {
  const product = mockProducts[productIndex];
  if (!product) throw new Error('Mock product not found.');
  return {
    productId: product.id,
    skuId: product.skuId,
    name: product.name,
    imageUrl: product.imageUrl,
    unitPriceCents: product.unitPriceCents,
    quantity,
    subtotalCents: asMoneyCents(product.unitPriceCents * quantity),
  };
}

interface OrderSeed {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  fulfillmentType: FulfillmentType;
  minutesAgo: number;
  items: QuoteLine[];
  payableCents: number;
  contactName: string;
  contactPhoneMasked: string;
  addressText?: string;
  note?: string;
  pickupCode?: string;
}

function makeOrder(seed: OrderSeed): OrderDetail {
  const isPaid = seed.status !== OrderStatus.PENDING_PAYMENT && seed.status !== OrderStatus.CLOSED;
  return {
    id: seed.id as OrderDetail['id'],
    orderNumber: seed.orderNumber,
    storeId: mockStoreId,
    storeName: '希夷客栈·南山店',
    status: seed.status,
    paymentStatus:
      seed.status === OrderStatus.REFUNDED
        ? PaymentStatus.REFUNDED
        : seed.status === OrderStatus.REFUNDING
          ? PaymentStatus.REFUNDING
          : isPaid
            ? PaymentStatus.PAID
            : PaymentStatus.UNPAID,
    fulfillmentType: seed.fulfillmentType,
    itemCount: seed.items.reduce((sum, item) => sum + item.quantity, 0),
    items: seed.items,
    payableCents: asMoneyCents(seed.payableCents),
    createdAt: isoMinutesAgo(seed.minutesAgo),
    expectedAt: isoMinutesAgo(seed.minutesAgo - 35),
    pickupCode: seed.pickupCode,
    contactName: seed.contactName,
    contactPhoneMasked: seed.contactPhoneMasked,
    addressText: seed.addressText,
    utensilRequired: false,
    note: seed.note ?? '',
    itemSubtotalCents: asMoneyCents(seed.payableCents - (seed.fulfillmentType === FulfillmentType.DELIVERY ? 300 : 0)),
    packagingFeeCents: asMoneyCents(0),
    deliveryFeeCents: asMoneyCents(seed.fulfillmentType === FulfillmentType.DELIVERY ? 300 : 0),
    discountCents: asMoneyCents(0),
    events: [
      {
        id: `${seed.id}-created`,
        type: 'ORDER_CREATED',
        title: '顾客提交订单',
        createdAt: isoMinutesAgo(seed.minutesAgo),
      },
      ...(isPaid
        ? [
            {
              id: `${seed.id}-paid`,
              type: 'PAYMENT_SUCCEEDED',
              title: '微信支付成功',
              createdAt: isoMinutesAgo(seed.minutesAgo - 1),
            },
          ]
        : []),
    ],
    courier:
      seed.status === OrderStatus.DELIVERING
        ? { name: '林师傅', phoneMasked: '138****5921' }
        : undefined,
  };
}

export const mockOrders: OrderDetail[] = [
  makeOrder({
    id: 'order-1008',
    orderNumber: 'XY202607150108',
    status: OrderStatus.PAID_WAITING_ACCEPTANCE,
    fulfillmentType: FulfillmentType.DELIVERY,
    minutesAgo: 7,
    items: [line(0, 4), line(4, 2)],
    payableCents: 2820,
    contactName: '周女士',
    contactPhoneMasked: '186****1038',
    addressText: '南山区春风里 3 栋 202',
    note: '豆浆不要加糖',
  }),
  makeOrder({
    id: 'order-1007',
    orderNumber: 'XY202607150107',
    status: OrderStatus.PAID_WAITING_ACCEPTANCE,
    fulfillmentType: FulfillmentType.PICKUP,
    minutesAgo: 3,
    items: [line(1, 3), line(2, 2)],
    payableCents: 1800,
    contactName: '陈先生',
    contactPhoneMasked: '135****7620',
    pickupCode: 'A107',
  }),
  makeOrder({
    id: 'order-1006',
    orderNumber: 'XY202607150106',
    status: OrderStatus.PREPARING,
    fulfillmentType: FulfillmentType.DELIVERY,
    minutesAgo: 18,
    items: [line(0, 6), line(1, 2)],
    payableCents: 3720,
    contactName: '许女士',
    contactPhoneMasked: '137****2281',
    addressText: '南山区海棠公寓 1 栋 806',
  }),
  makeOrder({
    id: 'order-1005',
    orderNumber: 'XY202607150105',
    status: OrderStatus.READY_FOR_DELIVERY,
    fulfillmentType: FulfillmentType.DELIVERY,
    minutesAgo: 26,
    items: [line(2, 4), line(4, 1)],
    payableCents: 2480,
    contactName: '吴先生',
    contactPhoneMasked: '139****8894',
    addressText: '南山区青云巷 18 号',
  }),
  makeOrder({
    id: 'order-1004',
    orderNumber: 'XY202607150104',
    status: OrderStatus.READY_FOR_PICKUP,
    fulfillmentType: FulfillmentType.PICKUP,
    minutesAgo: 22,
    items: [line(0, 2), line(3, 2)],
    payableCents: 1320,
    contactName: '唐女士',
    contactPhoneMasked: '188****3169',
    pickupCode: 'A104',
  }),
  makeOrder({
    id: 'order-1003',
    orderNumber: 'XY202607150103',
    status: OrderStatus.DELIVERING,
    fulfillmentType: FulfillmentType.DELIVERY,
    minutesAgo: 39,
    items: [line(0, 4), line(4, 2)],
    payableCents: 2820,
    contactName: '钟女士',
    contactPhoneMasked: '136****6055',
    addressText: '南山区云栖苑 7 栋 1204',
  }),
  makeOrder({
    id: 'order-1002',
    orderNumber: 'XY202607150102',
    status: OrderStatus.COMPLETED,
    fulfillmentType: FulfillmentType.PICKUP,
    minutesAgo: 64,
    items: [line(1, 4), line(4, 2)],
    payableCents: 2280,
    contactName: '梁先生',
    contactPhoneMasked: '133****7061',
    pickupCode: 'A102',
  }),
  makeOrder({
    id: 'order-1001',
    orderNumber: 'XY202607150101',
    status: OrderStatus.REFUNDING,
    fulfillmentType: FulfillmentType.DELIVERY,
    minutesAgo: 82,
    items: [line(2, 2), line(4, 1)],
    payableCents: 1640,
    contactName: '贺女士',
    contactPhoneMasked: '189****1207',
    addressText: '南山区松月街 9 号',
    note: '门店缺货，已联系顾客',
  }),
];

export const mockStoreConfig: StoreConfig = {
  id: mockStoreId,
  name: '希夷客栈·南山店',
  addressText: '深圳市南山区春风里 18 号',
  contactPhone: '0755-86662208',
  businessHours: '06:30–14:00',
  isOpen: true,
  acceptingOrders: true,
  estimatedMinutes: 35,
  deliveryFeeCents: asMoneyCents(300),
  freeDeliveryThresholdCents: asMoneyCents(3000),
  deliveryAreas: [
    {
      id: 'area-nearby',
      name: '门店周边',
      description: '春风里、青云巷、海棠公寓，约 3 公里',
      district: '南山区春风里、青云巷、海棠公寓',
      enabled: true,
      deliveryFeeCents: asMoneyCents(300),
      minimumOrderCents: asMoneyCents(1500),
    },
    {
      id: 'area-outer',
      name: '扩展配送区',
      description: '云栖苑、松月街，约 3–5 公里',
      district: '南山区云栖苑、松月街',
      enabled: false,
      deliveryFeeCents: asMoneyCents(600),
      minimumOrderCents: asMoneyCents(3000),
    },
  ],
  promotion: {
    enabled: true,
    thresholdCents: asMoneyCents(3000),
    discountCents: asMoneyCents(500),
  },
};

export const mockStaff: StaffMember[] = [
  {
    id: 'staff-admin',
    username: 'admin',
    name: '林知远',
    phoneMasked: '138****1108',
    role: StaffRole.ADMIN,
    enabled: true,
    lastActiveAt: isoMinutesAgo(1),
    createdAt: isoMinutesAgo(82_000),
  },
  {
    id: 'staff-operator',
    username: 'operator',
    name: '顾清禾',
    phoneMasked: '186****5270',
    role: StaffRole.STORE_OPERATOR,
    enabled: true,
    lastActiveAt: isoMinutesAgo(14),
    createdAt: isoMinutesAgo(32_000),
  },
  {
    id: 'staff-backup',
    username: 'backup',
    name: '方念安',
    phoneMasked: '135****2904',
    role: StaffRole.STORE_OPERATOR,
    enabled: false,
    createdAt: isoMinutesAgo(18_000),
  },
];

export const mockAuditLogs: AuditLog[] = [
  {
    id: 'audit-1',
    actorName: '顾清禾',
    actorRole: StaffRole.STORE_OPERATOR,
    action: 'ORDER_ACCEPTED',
    resource: '订单 XY202607150106',
    detail: '接单并进入制作流程',
    createdAt: isoMinutesAgo(16),
    requestId: 'req_mock_8f3c',
  },
  {
    id: 'audit-2',
    actorName: '林知远',
    actorRole: StaffRole.ADMIN,
    action: 'STORE_CONFIG_UPDATED',
    resource: '希夷客栈·南山店',
    detail: '预计履约时间由 30 分钟调整为 35 分钟',
    createdAt: isoMinutesAgo(96),
    requestId: 'req_mock_61ad',
  },
  {
    id: 'audit-3',
    actorName: '顾清禾',
    actorRole: StaffRole.STORE_OPERATOR,
    action: 'INVENTORY_UPDATED',
    resource: '红糖馒头',
    detail: '可售库存调整为 0，并下架商品',
    createdAt: isoMinutesAgo(128),
    requestId: 'req_mock_22b7',
  },
];
