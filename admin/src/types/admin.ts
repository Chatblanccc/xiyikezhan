import type {
  AdminOrderAction,
  CatalogResponse,
  CreateRefundRequest,
  FulfillmentType,
  MoneyCents,
  OrderDetail,
  OrderStatus,
  Product,
  StaffRole,
  StoreId,
} from '@xiyi/contracts';

export interface AdminSession {
  id: string;
  name: string;
  role: StaffRole;
  storeId: StoreId;
  storeName: string;
  avatarColor: string;
  accessToken?: string;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface OrderFilters {
  keyword?: string;
  status?: OrderStatus;
  fulfillmentType?: FulfillmentType;
  from?: string;
  to?: string;
}

export interface OrderPageRequest extends OrderFilters {
  page: number;
  pageSize: number;
}

export interface OrderPage {
  items: OrderDetail[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminOrderDetail extends OrderDetail {
  contactPhone: string;
}

export interface DashboardMetrics {
  pendingAcceptance: number;
  preparing: number;
  delivering: number;
  completedToday: number;
  revenueTodayCents: MoneyCents;
  averageFulfillmentMinutes: number;
}

export interface DashboardSnapshot {
  metrics: DashboardMetrics;
  orders: OrderDetail[];
  scopeLabel: string;
  updatedAt: string;
}

export interface ProductInventoryRecord extends Product {
  categoryName: string;
  reservedQuantity: number;
  updatedAt: string;
}

export interface ProductUpdate {
  name?: string;
  unitPriceCents?: MoneyCents;
  availableQuantity?: number;
  isAvailable?: boolean;
  isFeatured?: boolean;
}

export interface ProductCreateInput {
  categoryId: string;
  name: string;
  description: string;
  story: string;
  unitLabel: string;
  imageUrl: string;
  unitPriceCents: MoneyCents;
  stockQuantity: number;
  isFeatured: boolean;
  active: boolean;
}

export interface DeliveryArea {
  id: string;
  name: string;
  description: string;
  district: string;
  enabled: boolean;
  deliveryFeeCents: MoneyCents;
  minimumOrderCents: MoneyCents;
}

export interface DeliveryAreaInput {
  name: string;
  district: string;
  enabled: boolean;
  deliveryFeeCents: MoneyCents;
  minimumOrderCents: MoneyCents;
}

export interface PromotionConfig {
  enabled: boolean;
  thresholdCents: MoneyCents;
  discountCents: MoneyCents;
}

export interface StoreConfig {
  id: StoreId;
  name: string;
  addressText: string;
  contactPhone: string;
  businessHours: string;
  isOpen: boolean;
  acceptingOrders: boolean;
  estimatedMinutes: number;
  deliveryFeeCents: MoneyCents;
  freeDeliveryThresholdCents: MoneyCents | null;
  deliveryAreas: DeliveryArea[];
  promotion: PromotionConfig;
}

export interface StaffMember {
  id: string;
  username: string;
  name: string;
  phoneMasked: string;
  role: StaffRole;
  enabled: boolean;
  lastActiveAt?: string;
  createdAt: string;
}

export interface StaffCreateInput {
  username: string;
  displayName: string;
  password: string;
  role: StaffRole;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  resource: string;
  detail: string;
  createdAt: string;
  requestId: string;
}

export interface AdminApi {
  login(credentials: LoginCredentials): Promise<AdminSession>;
  getDashboard(storeId: StoreId): Promise<DashboardSnapshot>;
  listOrders(storeId: StoreId, request: OrderPageRequest): Promise<OrderPage>;
  getOrder(orderId: string): Promise<AdminOrderDetail>;
  updateOrder(
    orderId: string,
    action: AdminOrderAction,
    reason?: string,
    courierName?: string,
    courierPhone?: string,
  ): Promise<AdminOrderDetail>;
  createRefund(orderId: string, input: CreateRefundRequest): Promise<AdminOrderDetail>;
  getProducts(storeId: StoreId): Promise<ProductInventoryRecord[]>;
  createProduct(storeId: StoreId, input: ProductCreateInput): Promise<ProductInventoryRecord>;
  updateProduct(productId: string, input: ProductUpdate): Promise<ProductInventoryRecord>;
  getStoreConfig(storeId: StoreId): Promise<StoreConfig>;
  updateStoreConfig(storeId: StoreId, input: StoreConfig): Promise<StoreConfig>;
  createDeliveryArea(storeId: StoreId, input: DeliveryAreaInput): Promise<DeliveryArea>;
  updateDeliveryArea(storeId: StoreId, areaId: string, input: DeliveryAreaInput): Promise<DeliveryArea>;
  getStaff(storeId: StoreId): Promise<StaffMember[]>;
  createStaff(storeId: StoreId, input: StaffCreateInput): Promise<StaffMember>;
  updateStaff(staffId: string, input: Pick<StaffMember, 'enabled' | 'role'>): Promise<StaffMember>;
  getAuditLogs(storeId: StoreId): Promise<AuditLog[]>;
  getCatalog(storeId: StoreId): Promise<CatalogResponse>;
}
