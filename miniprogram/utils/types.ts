export type MoneyCents = number
export type StoreId = string

export type FulfillmentType = 'DELIVERY' | 'PICKUP'

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID_WAITING_ACCEPTANCE'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'READY_FOR_DELIVERY'
  | 'DELIVERING'
  | 'COMPLETED'
  | 'CLOSED'
  | 'REFUNDING'
  | 'REFUNDED'

export type PaymentState = 'PENDING' | 'PAID' | 'CANCELLED' | 'FAILED'

export interface Category {
  id: string
  name: string
}

export interface StoreView {
  id: StoreId
  name: string
  slogan: string
  isOpen: boolean
  acceptingOrders: boolean
  estimatedMinutes: number
  deliveryFeeCents: MoneyCents
  freeDeliveryThresholdCents: MoneyCents | null
  address?: string
  contactPhone?: string
  businessHours?: string
}

export interface CatalogProduct {
  id: string
  storeId: StoreId
  categoryId: string
  name: string
  tagline: string
  description: string
  craftStory: string
  priceCents: MoneyCents
  priceText: string
  image: string
  detailImage: string
  monthlySales: number
  soldOut: boolean
  featured: boolean
}

export interface CartLine {
  productId: string
  quantity: number
  selected: boolean
}

export interface CartViewLine extends CartLine {
  product: CatalogProduct
  subtotalCents: MoneyCents
  subtotalText: string
}

export interface Quote {
  itemTotalCents: MoneyCents
  packagingFeeCents: MoneyCents
  deliveryFeeCents: MoneyCents
  discountCents: MoneyCents
  payableCents: MoneyCents
  itemTotalText: string
  packagingFeeText: string
  deliveryFeeText: string
  discountText: string
  payableText: string
}

export interface Address {
  id: string
  contactName: string
  phone: string
  province: string
  city: string
  district: string
  detail: string
  label: string
  isDefault: boolean
}

export interface OrderItemSnapshot {
  productId: string
  name: string
  image: string
  unitPriceCents: MoneyCents
  quantity: number
}

export interface OrderEvent {
  time: string
  label: string
  state: 'done' | 'current' | 'upcoming' | 'warning'
}

export interface MockOrder {
  id: string
  storeId: StoreId
  storeName: string
  createdAt: string
  fulfillmentType: FulfillmentType
  address?: Address
  pickupCode?: string
  items: OrderItemSnapshot[]
  itemCount: number
  itemTotalCents: MoneyCents
  packagingFeeCents: MoneyCents
  deliveryFeeCents: MoneyCents
  discountCents: MoneyCents
  payableCents: MoneyCents
  status: OrderStatus
  paymentState: PaymentState
  estimatedTime: string
  utensils: string
  note: string
  events: OrderEvent[]
}

export interface OrderView extends MockOrder {
  statusLabel: string
  statusTone: 'green' | 'red' | 'gold' | 'muted'
  payableText: string
  itemSummary: string
  createdAtText: string
  primaryAction: string
  secondaryAction: string
  previewImages: string[]
  courierName?: string
  courierPhoneMasked?: string
  courierPhone?: string
}
