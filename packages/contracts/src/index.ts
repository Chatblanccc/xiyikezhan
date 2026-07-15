export type Brand<T, Name extends string> = T & { readonly __brand: Name };

export type MoneyCents = Brand<number, 'MoneyCents'>;
export type StoreId = Brand<string, 'StoreId'>;
export type ProductId = Brand<string, 'ProductId'>;
export type SkuId = Brand<string, 'SkuId'>;
export type QuoteId = Brand<string, 'QuoteId'>;
export type OrderId = Brand<string, 'OrderId'>;
export type CustomerId = Brand<string, 'CustomerId'>;
export type PaymentId = Brand<string, 'PaymentId'>;
export type RefundId = Brand<string, 'RefundId'>;

export const asMoneyCents = (value: number): MoneyCents => {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Money must be a non-negative integer amount in cents.');
  }
  return value as MoneyCents;
};

export enum FulfillmentType {
  DELIVERY = 'DELIVERY',
  PICKUP = 'PICKUP',
}

export enum OrderStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PAID_WAITING_ACCEPTANCE = 'PAID_WAITING_ACCEPTANCE',
  PREPARING = 'PREPARING',
  READY_FOR_PICKUP = 'READY_FOR_PICKUP',
  READY_FOR_DELIVERY = 'READY_FOR_DELIVERY',
  DELIVERING = 'DELIVERING',
  COMPLETED = 'COMPLETED',
  CLOSED = 'CLOSED',
  REFUNDING = 'REFUNDING',
  REFUNDED = 'REFUNDED',
}

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PROCESSING = 'PROCESSING',
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUNDING = 'REFUNDING',
  REFUNDED = 'REFUNDED',
}

export enum RefundStatus {
  REQUESTED = 'REQUESTED',
  PROCESSING = 'PROCESSING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
}

export enum StaffRole {
  ADMIN = 'ADMIN',
  STORE_OPERATOR = 'STORE_OPERATOR',
}

export enum AdminOrderAction {
  ACCEPT = 'ACCEPT',
  REJECT = 'REJECT',
  START_PREPARING = 'START_PREPARING',
  MARK_READY = 'MARK_READY',
  DISPATCH = 'DISPATCH',
  COMPLETE = 'COMPLETE',
}

export interface StoreSummary {
  id: StoreId;
  name: string;
  slogan: string;
  addressText: string;
  contactPhone: string;
  businessHours: string;
  isOpen: boolean;
  acceptingOrders: boolean;
  estimatedMinutes: number;
  deliveryFeeCents: MoneyCents;
  freeDeliveryThresholdCents: MoneyCents | null;
}

export interface Product {
  id: ProductId;
  storeId: StoreId;
  skuId: SkuId;
  categoryId: string;
  name: string;
  description: string;
  story: string;
  unitLabel: string;
  unitPriceCents: MoneyCents;
  imageUrl: string;
  monthlySales: number;
  isFeatured: boolean;
  availableQuantity: number;
  isAvailable: boolean;
}

/** Every v1 product owns exactly one active default SKU; the separate entity keeps packaging extensible. */
export interface DefaultSku {
  id: SkuId;
  storeId: StoreId;
  productId: ProductId;
  name: string;
  unitLabel: string;
  priceCents: MoneyCents;
  isActive: boolean;
}

export interface DailyInventory {
  id: string;
  storeId: StoreId;
  skuId: SkuId;
  businessDate: string;
  totalQuantity: number;
  reservedQuantity: number;
  soldQuantity: number;
  version: number;
}

export interface CatalogResponse {
  store: StoreSummary;
  categories: Array<{ id: string; name: string }>;
  products: Product[];
  promotion: {
    thresholdCents: MoneyCents;
    discountCents: MoneyCents;
    label: string;
  } | null;
}

export interface CartLineInput {
  productId: ProductId;
  quantity: number;
}

export interface DeliveryAddressInput {
  recipientName: string;
  phone: string;
  province: string;
  city: string;
  district: string;
  detail: string;
  latitude?: number;
  longitude?: number;
}

export interface QuoteRequest {
  storeId: StoreId;
  fulfillmentType: FulfillmentType;
  items: CartLineInput[];
  address?: DeliveryAddressInput;
}

export interface QuoteLine {
  productId: ProductId;
  skuId: SkuId;
  name: string;
  imageUrl: string;
  unitPriceCents: MoneyCents;
  quantity: number;
  subtotalCents: MoneyCents;
}

export interface QuoteResponse {
  id: QuoteId;
  storeId: StoreId;
  fulfillmentType: FulfillmentType;
  items: QuoteLine[];
  itemSubtotalCents: MoneyCents;
  packagingFeeCents: MoneyCents;
  deliveryFeeCents: MoneyCents;
  discountCents: MoneyCents;
  payableCents: MoneyCents;
  expiresAt: string;
  warnings: string[];
}

export interface CreateOrderRequest {
  quoteId: QuoteId;
  contactName: string;
  /** Optional only when the authenticated customer has already bound a verified WeChat phone number. */
  contactPhone?: string;
  address?: DeliveryAddressInput;
  utensilRequired: boolean;
  note: string;
}

export interface OrderEvent {
  id: string;
  type: string;
  title: string;
  detail?: string;
  createdAt: string;
}

/** Immutable item data captured when an order is created. */
export interface OrderItemSnapshot {
  productId: ProductId;
  skuId: SkuId;
  productName: string;
  skuName: string;
  imageUrl: string;
  unitLabel: string;
  unitPriceCents: MoneyCents;
  quantity: number;
  subtotalCents: MoneyCents;
}

export interface Payment {
  id: PaymentId;
  orderId: OrderId;
  provider: 'WECHAT' | 'MOCK';
  providerTransactionId?: string;
  status: PaymentStatus;
  amountCents: MoneyCents;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Refund {
  id: RefundId;
  orderId: OrderId;
  paymentId: PaymentId;
  providerRefundId?: string;
  status: RefundStatus;
  amountCents: MoneyCents;
  reason: string;
  requestedAt: string;
  completedAt?: string;
}

export interface Fulfillment {
  orderId: OrderId;
  type: FulfillmentType;
  expectedAt?: string;
  pickupCode?: string;
  deliveryAddressText?: string;
  courierName?: string;
  courierPhoneMasked?: string;
}

export interface FeatureFlags {
  breakfastReservation: boolean;
  membershipPoints: boolean;
  coupons: boolean;
  weeklyPass: boolean;
  favorites: boolean;
  reviews: boolean;
  invoices: boolean;
}

export interface OrderSummary {
  id: OrderId;
  orderNumber: string;
  storeId: StoreId;
  storeName: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentType: FulfillmentType;
  itemCount: number;
  items: QuoteLine[];
  payableCents: MoneyCents;
  createdAt: string;
  expectedAt?: string;
  pickupCode?: string;
}

export interface OrderDetail extends OrderSummary {
  contactName: string;
  contactPhoneMasked: string;
  addressText?: string;
  utensilRequired: boolean;
  note: string;
  itemSubtotalCents: MoneyCents;
  packagingFeeCents: MoneyCents;
  deliveryFeeCents: MoneyCents;
  discountCents: MoneyCents;
  events: OrderEvent[];
  courier?: { name: string; phoneMasked: string; phone?: string };
}

export interface WechatPrepayResponse {
  paymentId: string;
  timeStamp: string;
  nonceStr: string;
  package: string;
  signType: 'RSA';
  paySign: string;
  mock: boolean;
}

export interface AdminOrderActionRequest {
  action: AdminOrderAction;
  reason?: string;
  courierName?: string;
  courierPhone?: string;
}

export interface CreateRefundRequest {
  amountCents: MoneyCents;
  reason: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  requestId: string;
  details?: Record<string, unknown>;
}
