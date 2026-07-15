import { apiBaseUrl, isRemoteApiConfigured } from '../config/env'
import { clearLocalAccountDeleted } from './account'
import { formatDateTime, formatMoney } from './format'
import type {
  Address,
  CatalogProduct,
  Category,
  FulfillmentType,
  OrderEvent,
  OrderItemSnapshot,
  OrderStatus,
  OrderView,
  PaymentState,
  Quote,
  StoreView,
} from './types'

const ACCESS_TOKEN_KEY = 'xiyi.access-token.v1'

type HttpMethod = 'GET' | 'POST' | 'DELETE'

interface ApiErrorBody {
  code?: string
  message?: string
  requestId?: string
  details?: Record<string, unknown>
}

export class ApiRequestError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly requestId = '',
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

export class PaymentCancelledError extends Error {
  constructor() {
    super('用户取消支付')
    this.name = 'PaymentCancelledError'
  }
}

interface LoginResponse {
  accessToken: string
  expiresIn: number
  customer: { id: string }
}

export interface WechatPhoneBindingResponse {
  phoneMasked: string
}

export interface WechatSubscriptionConfigResponse {
  enabled: boolean
  templateIds: string[]
}

export interface RemoteCatalogProduct {
  id: string
  storeId: string
  skuId: string
  categoryId: string
  name: string
  description: string
  story: string
  unitLabel: string
  unitPriceCents: number
  imageUrl: string
  monthlySales: number
  isFeatured: boolean
  availableQuantity: number
  isAvailable: boolean
}

export interface RemoteCatalogResponse {
  store: {
    id: string
    name: string
    slogan: string
    isOpen: boolean
    acceptingOrders: boolean
    estimatedMinutes: number
    deliveryFeeCents: number
    freeDeliveryThresholdCents: number | null
    addressText: string
    contactPhone: string
    businessHours: string
  }
  categories: Category[]
  products: RemoteCatalogProduct[]
  promotion: { thresholdCents: number; discountCents: number; label: string } | null
}

export interface RemoteQuoteLine {
  productId: string
  skuId: string
  name: string
  imageUrl: string
  unitPriceCents: number
  quantity: number
  subtotalCents: number
}

export interface RemoteQuoteResponse {
  id: string
  storeId: string
  fulfillmentType: FulfillmentType
  items: RemoteQuoteLine[]
  itemSubtotalCents: number
  packagingFeeCents: number
  deliveryFeeCents: number
  discountCents: number
  payableCents: number
  expiresAt: string
  warnings: string[]
}

interface RemoteOrderItem {
  productId: string
  skuId: string
  name?: string
  productName?: string
  imageUrl: string
  unitPriceCents: number
  quantity: number
  subtotalCents: number
}

interface RemoteOrderEvent {
  id: string
  type: string
  title: string
  detail?: string
  createdAt: string
}

export interface RemoteOrderDetail {
  id: string
  orderNumber: string
  storeId: string
  storeName: string
  status: OrderStatus
  paymentStatus: 'UNPAID' | 'PROCESSING' | 'PAID' | 'FAILED' | 'REFUNDING' | 'REFUNDED'
  fulfillmentType: FulfillmentType
  itemCount: number
  items: RemoteOrderItem[]
  payableCents: number
  createdAt: string
  expectedAt?: string
  pickupCode?: string
  contactName: string
  contactPhoneMasked: string
  addressText?: string
  utensilRequired: boolean
  note: string
  itemSubtotalCents: number
  packagingFeeCents: number
  deliveryFeeCents: number
  discountCents: number
  events: RemoteOrderEvent[]
  courier?: { name: string; phoneMasked: string; phone?: string }
}

export interface WechatPrepayResponse {
  paymentId: string
  timeStamp: string
  nonceStr: string
  package: string
  signType: 'RSA'
  paySign: string
  mock: boolean
}

interface RequestOptions {
  method?: HttpMethod
  data?: Record<string, unknown>
  headers?: Record<string, string>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function errorBody(value: unknown): ApiErrorBody {
  if (!isRecord(value)) {
    return {}
  }
  return {
    code: typeof value.code === 'string' ? value.code : undefined,
    message: typeof value.message === 'string' ? value.message : undefined,
    requestId: typeof value.requestId === 'string' ? value.requestId : undefined,
    details: isRecord(value.details) ? value.details : undefined,
  }
}

function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = apiBaseUrl()
  if (!baseUrl) {
    return Promise.reject(new ApiRequestError(0, 'API_NOT_CONFIGURED', '尚未配置生产 API 地址'))
  }
  return new Promise<T>((resolve, reject) => {
    wx.request({
      url: `${baseUrl}${path}`,
      method: options.method || 'GET',
      data: options.data,
      header: {
        'content-type': 'application/json',
        ...options.headers,
      },
      timeout: 12000,
      success: (response) => {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data as T)
          return
        }
        const body = errorBody(response.data)
        reject(new ApiRequestError(
          response.statusCode,
          body.code || 'API_REQUEST_FAILED',
          body.message || '服务暂时不可用，请稍后再试',
          body.requestId,
          body.details,
        ))
      },
      fail: (failure) => {
        reject(new ApiRequestError(0, 'NETWORK_ERROR', failure.errMsg || '网络连接失败'))
      },
    })
  })
}

function loginCode(): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    wx.login({
      success: (result) => {
        if (result.code) {
          resolve(result.code)
        } else {
          reject(new ApiRequestError(0, 'WECHAT_LOGIN_FAILED', '微信登录未返回有效凭证'))
        }
      },
      fail: (failure) => reject(new ApiRequestError(0, 'WECHAT_LOGIN_FAILED', failure.errMsg)),
    })
  })
}

async function accessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const stored: unknown = wx.getStorageSync(ACCESS_TOKEN_KEY)
    if (typeof stored === 'string' && stored) {
      return stored
    }
  }
  const code = await loginCode()
  const result = await request<LoginResponse>('/v1/auth/wechat', {
    method: 'POST',
    data: { code },
  })
  wx.setStorageSync(ACCESS_TOKEN_KEY, result.accessToken)
  clearLocalAccountDeleted()
  return result.accessToken
}

export function clearAccessToken(): void {
  wx.removeStorageSync(ACCESS_TOKEN_KEY)
}

async function authorizedRequest<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const token = await accessToken()
  try {
    return await request<T>(path, {
      ...options,
      headers: { ...options.headers, Authorization: `Bearer ${token}` },
    })
  } catch (error) {
    if (retry && error instanceof ApiRequestError && error.statusCode === 401) {
      wx.removeStorageSync(ACCESS_TOKEN_KEY)
      const refreshedToken = await accessToken(true)
      return request<T>(path, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${refreshedToken}` },
      })
    }
    throw error
  }
}

function addressInput(address: Address): Record<string, unknown> {
  return {
    recipientName: address.contactName,
    phone: address.phone,
    province: address.province,
    city: address.city,
    district: address.district,
    detail: address.detail,
  }
}

export { isRemoteApiConfigured }

export async function fetchCatalog(storeId: string): Promise<{ store: StoreView; categories: Category[]; products: CatalogProduct[] }> {
  const catalog = await request<RemoteCatalogResponse>(`/v1/stores/${encodeURIComponent(storeId)}/catalog`)
  return {
    store: {
      id: catalog.store.id,
      name: catalog.store.name,
      slogan: catalog.store.slogan,
      isOpen: catalog.store.isOpen,
      acceptingOrders: catalog.store.acceptingOrders,
      estimatedMinutes: catalog.store.estimatedMinutes,
      deliveryFeeCents: catalog.store.deliveryFeeCents,
      freeDeliveryThresholdCents: catalog.store.freeDeliveryThresholdCents,
      address: catalog.store.addressText,
      contactPhone: catalog.store.contactPhone,
      businessHours: catalog.store.businessHours,
    },
    categories: catalog.categories,
    products: catalog.products.map((product) => ({
      id: product.id,
      storeId: product.storeId,
      categoryId: product.categoryId,
      name: product.name,
      tagline: product.description,
      description: product.description,
      craftStory: product.story,
      priceCents: product.unitPriceCents,
      priceText: formatMoney(product.unitPriceCents),
      image: product.imageUrl,
      detailImage: product.imageUrl,
      monthlySales: product.monthlySales,
      soldOut: product.availableQuantity <= 0,
      featured: product.isFeatured,
    })),
  }
}

export async function createRemoteQuote(
  storeId: string,
  fulfillmentType: FulfillmentType,
  items: Array<{ productId: string; quantity: number }>,
  address?: Address,
): Promise<RemoteQuoteResponse> {
  return request<RemoteQuoteResponse>('/v1/quotes', {
    method: 'POST',
    data: {
      storeId,
      fulfillmentType,
      items,
      ...(address ? { address: addressInput(address) } : {}),
    },
  })
}

export async function createRemoteOrder(
  quoteId: string,
  contactName: string,
  contactPhone: string | undefined,
  address: Address | undefined,
  utensilRequired: boolean,
  note: string,
  idempotencyKey: string,
): Promise<RemoteOrderDetail> {
  return authorizedRequest<RemoteOrderDetail>('/v1/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    data: {
      quoteId,
      contactName,
      ...(contactPhone ? { contactPhone } : {}),
      ...(address ? { address: addressInput(address) } : {}),
      utensilRequired,
      note,
    },
  })
}

export function bindWechatPhone(code: string): Promise<WechatPhoneBindingResponse> {
  return authorizedRequest<WechatPhoneBindingResponse>('/v1/auth/wechat-phone', {
    method: 'POST',
    data: { code },
  })
}

export async function deleteRemoteCustomer(): Promise<void> {
  await authorizedRequest<unknown>('/v1/customers/me', { method: 'DELETE' })
  clearAccessToken()
}

export function getWechatSubscriptionConfig(): Promise<WechatSubscriptionConfigResponse> {
  return request<WechatSubscriptionConfigResponse>('/v1/wechat/subscription-config')
}

export function requestWechatOrderSubscription(templateIds: string[]): void {
  if (templateIds.length === 0) {
    return
  }
  wx.requestSubscribeMessage({
    tmplIds: templateIds.slice(0, 3),
    // Subscription consent is optional and must not block order creation.
    success: () => undefined,
    fail: () => undefined,
  })
}

export function createWechatPrepay(orderId: string): Promise<WechatPrepayResponse> {
  return authorizedRequest<WechatPrepayResponse>(`/v1/orders/${encodeURIComponent(orderId)}/wechat-prepay`, {
    method: 'POST',
  })
}

export function getRemoteOrder(orderId: string): Promise<RemoteOrderDetail> {
  return authorizedRequest<RemoteOrderDetail>(`/v1/orders/${encodeURIComponent(orderId)}`)
}

export function listRemoteOrders(page = 1, pageSize = 20): Promise<{
  items: RemoteOrderDetail[]
  total: number
  page: number
  pageSize: number
}> {
  const query = `?page=${encodeURIComponent(String(page))}&pageSize=${encodeURIComponent(String(pageSize))}`
  return authorizedRequest<{
    items: RemoteOrderDetail[]
    total: number
    page: number
    pageSize: number
  }>(`/v1/orders${query}`)
}

export function cancelRemoteOrder(orderId: string): Promise<RemoteOrderDetail> {
  return authorizedRequest<RemoteOrderDetail>(`/v1/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
  })
}

export function invokeWechatPayment(prepay: WechatPrepayResponse): Promise<void> {
  if (prepay.mock) {
    return Promise.reject(new ApiRequestError(409, 'REMOTE_PAYMENT_IS_MOCK', '服务端当前仍使用模拟支付网关'))
  }
  return new Promise<void>((resolve, reject) => {
    wx.requestPayment({
      timeStamp: prepay.timeStamp,
      nonceStr: prepay.nonceStr,
      package: prepay.package,
      signType: prepay.signType,
      paySign: prepay.paySign,
      success: () => resolve(),
      fail: (failure) => {
        if (failure.errMsg.toLowerCase().includes('cancel')) {
          reject(new PaymentCancelledError())
        } else {
          reject(new ApiRequestError(0, 'WECHAT_PAYMENT_FAILED', failure.errMsg || '微信支付未完成'))
        }
      },
    })
  })
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

export async function queryOrderAfterPayment(orderId: string): Promise<RemoteOrderDetail> {
  let order = await getRemoteOrder(orderId)
  for (let attempt = 0; attempt < 5 && order.paymentStatus !== 'PAID'; attempt += 1) {
    await wait(700)
    order = await getRemoteOrder(orderId)
  }
  return order
}

export function remoteQuoteToQuote(remote: RemoteQuoteResponse): Quote {
  return {
    itemTotalCents: remote.itemSubtotalCents,
    packagingFeeCents: remote.packagingFeeCents,
    deliveryFeeCents: remote.deliveryFeeCents,
    discountCents: remote.discountCents,
    payableCents: remote.payableCents,
    itemTotalText: formatMoney(remote.itemSubtotalCents),
    packagingFeeText: formatMoney(remote.packagingFeeCents),
    deliveryFeeText: formatMoney(remote.deliveryFeeCents),
    discountText: formatMoney(remote.discountCents),
    payableText: formatMoney(remote.payableCents),
  }
}

function paymentState(status: RemoteOrderDetail['paymentStatus']): PaymentState {
  switch (status) {
    case 'PAID':
      return 'PAID'
    case 'FAILED':
      return 'FAILED'
    case 'UNPAID':
    case 'PROCESSING':
    case 'REFUNDING':
    case 'REFUNDED':
      return 'PENDING'
  }
}

function statusMeta(status: OrderStatus): { label: string; tone: OrderView['statusTone'] } {
  const mapping: Record<OrderStatus, { label: string; tone: OrderView['statusTone'] }> = {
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
  return mapping[status]
}

function actionLabels(status: OrderStatus): { primary: string; secondary: string } {
  if (status === 'PENDING_PAYMENT') {
    return { primary: '继续支付', secondary: '取消订单' }
  }
  if (['PAID_WAITING_ACCEPTANCE', 'PREPARING', 'READY_FOR_PICKUP', 'READY_FOR_DELIVERY', 'DELIVERING'].includes(status)) {
    return { primary: '查看进度', secondary: '联系商家' }
  }
  return { primary: '再来一单', secondary: '查看详情' }
}

function eventTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}

export function remoteOrderToView(remote: RemoteOrderDetail): OrderView {
  const itemSnapshots: OrderItemSnapshot[] = remote.items.map((item) => ({
    productId: item.productId,
    name: item.name || item.productName || '商品',
    image: item.imageUrl,
    unitPriceCents: item.unitPriceCents,
    quantity: item.quantity,
  }))
  const events: OrderEvent[] = remote.events.map((event, index) => ({
    time: eventTime(event.createdAt),
    label: event.detail ? `${event.title} · ${event.detail}` : event.title,
    state: index === remote.events.length - 1 && !['COMPLETED', 'CLOSED', 'REFUNDED'].includes(remote.status) ? 'current' : 'done',
  }))
  const address: Address | undefined = remote.addressText ? {
    id: `remote-${remote.id}`,
    contactName: remote.contactName,
    phone: remote.contactPhoneMasked,
    province: '',
    city: '',
    district: '',
    detail: remote.addressText,
    label: '收货地址',
    isDefault: false,
  } : undefined
  const meta = statusMeta(remote.status)
  const actions = actionLabels(remote.status)
  const estimatedTime = remote.expectedAt ? eventTime(remote.expectedAt) : '约25分钟'
  return {
    id: remote.id,
    storeId: remote.storeId,
    storeName: remote.storeName,
    createdAt: remote.createdAt,
    fulfillmentType: remote.fulfillmentType,
    address,
    pickupCode: remote.pickupCode,
    items: itemSnapshots,
    itemCount: remote.itemCount,
    itemTotalCents: remote.itemSubtotalCents,
    packagingFeeCents: remote.packagingFeeCents,
    deliveryFeeCents: remote.deliveryFeeCents,
    discountCents: remote.discountCents,
    payableCents: remote.payableCents,
    status: remote.status,
    paymentState: paymentState(remote.paymentStatus),
    estimatedTime,
    utensils: remote.utensilRequired ? '需要餐具' : '无需餐具',
    note: remote.note,
    events,
    statusLabel: meta.label,
    statusTone: meta.tone,
    payableText: formatMoney(remote.payableCents),
    itemSummary: itemSnapshots.map((item) => `${item.name}×${item.quantity}`).join(' · '),
    createdAtText: formatDateTime(remote.createdAt),
    primaryAction: actions.primary,
    secondaryAction: actions.secondary,
    previewImages: itemSnapshots.slice(0, 3).map((item) => item.image),
    courierName: remote.courier?.name,
    courierPhoneMasked: remote.courier?.phoneMasked,
    courierPhone: remote.courier?.phone,
  }
}

export function createIdempotencyKey(): string {
  return `mini-${Date.now()}-${Math.floor(Math.random() * 1_000_000_000).toString(36)}`
}
