import { STORE_ID, STORE_NAME } from './catalog'
import { isLocalAccountDeleted } from './account'
import { selectedAddress } from './addresses'
import { formatDateTime, formatMoney, orderNumber } from './format'
import type {
  FulfillmentType,
  MockOrder,
  OrderItemSnapshot,
  OrderStatus,
  OrderView,
  PaymentState,
  Quote,
} from './types'
import type { CartViewLine } from './types'

const ORDER_STORAGE_KEY = 'xiyi.orders.v1'

interface OrderStorage {
  version: 1
  orders: MockOrder[]
}

const STATUS_META: Record<OrderStatus, { label: string; tone: OrderView['statusTone'] }> = {
  PENDING_PAYMENT: { label: '待付款', tone: 'gold' },
  PAID_WAITING_ACCEPTANCE: { label: '待接单', tone: 'gold' },
  PREPARING: { label: '制作中', tone: 'green' },
  READY_FOR_PICKUP: { label: '待自取', tone: 'green' },
  READY_FOR_DELIVERY: { label: '待配送', tone: 'green' },
  DELIVERING: { label: '配送中', tone: 'green' },
  COMPLETED: { label: '已完成', tone: 'muted' },
  CLOSED: { label: '已关闭', tone: 'muted' },
  REFUNDING: { label: '退款中', tone: 'gold' },
  REFUNDED: { label: '已退款', tone: 'muted' },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isOrder(value: unknown): value is MockOrder {
  if (!isRecord(value)) {
    return false
  }
  return typeof value.id === 'string'
    && typeof value.storeId === 'string'
    && typeof value.status === 'string'
    && typeof value.paymentState === 'string'
    && Array.isArray(value.items)
    && Array.isArray(value.events)
}

function writeOrders(orders: MockOrder[]): void {
  const storage: OrderStorage = { version: 1, orders }
  wx.setStorageSync(ORDER_STORAGE_KEY, storage)
}

function sampleOrders(): MockOrder[] {
  const address = selectedAddress()
  const now = new Date()
  const preparing: MockOrder = {
    id: 'XY202607150826',
    storeId: STORE_ID,
    storeName: STORE_NAME,
    createdAt: new Date(now.getTime() - 12 * 60 * 1000).toISOString(),
    fulfillmentType: 'DELIVERY',
    address,
    items: [
      { productId: 'pork-bun', name: '希夷鲜肉包', image: '/assets/images/pork-bun.jpg', unitPriceCents: 380, quantity: 4 },
      { productId: 'millet-congee', name: '现熬小米粥', image: '/assets/images/millet-congee.jpg', unitPriceCents: 600, quantity: 1 },
      { productId: 'vegetable-bun', name: '香菇青菜包', image: '/assets/images/vegetable-bun.jpg', unitPriceCents: 350, quantity: 2 },
    ],
    itemCount: 7,
    itemTotalCents: 2820,
    packagingFeeCents: 100,
    deliveryFeeCents: 300,
    discountCents: 300,
    payableCents: 2920,
    status: 'PREPARING',
    paymentState: 'PAID',
    estimatedTime: '08:35',
    utensils: '无需餐具',
    note: '',
    events: [
      { time: '08:11', label: '商家已接单', state: 'done' },
      { time: '08:15', label: '包子正在现蒸 · 当前', state: 'current' },
      { time: '预计08:23', label: '骑手取餐', state: 'upcoming' },
      { time: '预计08:35', label: '送达', state: 'upcoming' },
    ],
  }
  const completed: MockOrder = {
    ...preparing,
    id: 'XY202607120748',
    createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    items: [
      { productId: 'preserved-vegetable-bun', name: '梅干菜肉包', image: '/assets/images/preserved-vegetable-bun.jpg', unitPriceCents: 480, quantity: 2 },
      { productId: 'soy-milk', name: '陈皮豆浆', image: '/assets/images/soy-milk.jpg', unitPriceCents: 900, quantity: 1 },
      { productId: 'custard-bun', name: '流沙奶黄包', image: '/assets/images/custard-bun.jpg', unitPriceCents: 580, quantity: 1 },
    ],
    itemCount: 4,
    itemTotalCents: 2440,
    packagingFeeCents: 100,
    deliveryFeeCents: 300,
    discountCents: 0,
    payableCents: 2840,
    status: 'COMPLETED',
    estimatedTime: '已送达',
    events: [
      { time: '07:48', label: '订单已支付', state: 'done' },
      { time: '07:51', label: '商家已接单', state: 'done' },
      { time: '08:07', label: '骑手取餐', state: 'done' },
      { time: '08:18', label: '订单已送达', state: 'done' },
    ],
  }
  return [preparing, completed]
}

export function ensureOrdersSeeded(): void {
  if (isLocalAccountDeleted()) {
    return
  }
  const raw: unknown = wx.getStorageSync(ORDER_STORAGE_KEY)
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.orders)) {
    writeOrders(sampleOrders())
  }
}

export function clearLocalOrders(): void {
  wx.removeStorageSync(ORDER_STORAGE_KEY)
}

export function readOrders(): MockOrder[] {
  ensureOrdersSeeded()
  const raw: unknown = wx.getStorageSync(ORDER_STORAGE_KEY)
  if (!isRecord(raw) || !Array.isArray(raw.orders)) {
    return []
  }
  return raw.orders.filter(isOrder)
}

export function createOrder(
  lines: CartViewLine[],
  quote: Quote,
  fulfillmentType: FulfillmentType,
  utensils: string,
  note: string,
): MockOrder {
  const now = new Date()
  const items: OrderItemSnapshot[] = lines.map((line) => ({
    productId: line.product.id,
    name: line.product.name,
    image: line.product.image,
    unitPriceCents: line.product.priceCents,
    quantity: line.quantity,
  }))
  const order: MockOrder = {
    id: orderNumber(now),
    storeId: STORE_ID,
    storeName: STORE_NAME,
    createdAt: now.toISOString(),
    fulfillmentType,
    address: fulfillmentType === 'DELIVERY' ? selectedAddress() : undefined,
    pickupCode: fulfillmentType === 'PICKUP' ? `${Math.floor(1000 + Math.random() * 9000)}` : undefined,
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    itemTotalCents: quote.itemTotalCents,
    packagingFeeCents: quote.packagingFeeCents,
    deliveryFeeCents: quote.deliveryFeeCents,
    discountCents: quote.discountCents,
    payableCents: quote.payableCents,
    status: 'PENDING_PAYMENT',
    paymentState: 'PENDING',
    estimatedTime: fulfillmentType === 'DELIVERY' ? '约25分钟' : '约18分钟',
    utensils,
    note,
    events: [{ time: '刚刚', label: '订单已创建，等待支付', state: 'current' }],
  }
  writeOrders([order, ...readOrders()])
  return order
}

export function findOrder(orderId: string): MockOrder | undefined {
  return readOrders().find((order) => order.id === orderId)
}

export function updateOrderPayment(orderId: string, paymentState: PaymentState): MockOrder | undefined {
  let updated: MockOrder | undefined
  const orders = readOrders().map((order) => {
    if (order.id !== orderId) {
      return order
    }
    const next: MockOrder = paymentState === 'PAID'
      ? {
        ...order,
        paymentState,
        status: 'PREPARING',
        events: [
          { time: '刚刚', label: '支付成功', state: 'done' },
          { time: '刚刚', label: '商家已接单', state: 'done' },
          { time: '当前', label: '包子正在现蒸', state: 'current' },
          { time: `预计${order.estimatedTime}`, label: order.fulfillmentType === 'DELIVERY' ? '骑手配送' : '到店自取', state: 'upcoming' },
        ],
      }
      : {
        ...order,
        paymentState,
        events: [{ time: '刚刚', label: paymentState === 'CANCELLED' ? '支付已取消，可继续支付' : '支付失败，请稍后重试', state: 'warning' }],
      }
    updated = next
    return next
  })
  writeOrders(orders)
  return updated
}

export function updateOrderStatus(orderId: string, status: OrderStatus): MockOrder | undefined {
  let updated: MockOrder | undefined
  const orders = readOrders().map((order) => {
    if (order.id !== orderId) {
      return order
    }
    const next = { ...order, status }
    updated = next
    return next
  })
  writeOrders(orders)
  return updated
}

function actionLabels(status: OrderStatus): { primary: string; secondary: string } {
  switch (status) {
    case 'PENDING_PAYMENT':
      return { primary: '继续支付', secondary: '取消订单' }
    case 'PREPARING':
    case 'PAID_WAITING_ACCEPTANCE':
    case 'READY_FOR_DELIVERY':
    case 'READY_FOR_PICKUP':
    case 'DELIVERING':
      return { primary: '查看进度', secondary: '联系商家' }
    case 'COMPLETED':
      return { primary: '再来一单', secondary: '查看详情' }
    case 'REFUNDING':
      return { primary: '查看退款', secondary: '联系商家' }
    case 'CLOSED':
    case 'REFUNDED':
      return { primary: '再来一单', secondary: '查看详情' }
  }
}

export function orderView(order: MockOrder): OrderView {
  const meta = STATUS_META[order.status]
  const actions = actionLabels(order.status)
  return {
    ...order,
    statusLabel: meta.label,
    statusTone: meta.tone,
    payableText: formatMoney(order.payableCents),
    itemSummary: order.items.map((item) => `${item.name}×${item.quantity}`).join(' · '),
    createdAtText: formatDateTime(order.createdAt),
    primaryAction: actions.primary,
    secondaryAction: actions.secondary,
    previewImages: order.items.slice(0, 3).map((item) => item.image),
  }
}

export function orderViews(): OrderView[] {
  return readOrders().map(orderView)
}
