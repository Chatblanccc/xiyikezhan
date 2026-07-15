import type {
  AdminOrderAction,
  CatalogResponse,
  CreateRefundRequest,
  OrderDetail,
  StoreId,
} from '@xiyi/contracts';
import { asMoneyCents } from '@xiyi/contracts';
import { MockAdminApi } from '../mocks/mockApi';
import type {
  AdminOrderDetail,
  AdminApi,
  AuditLog,
  AdminSession,
  DashboardSnapshot,
  DeliveryArea,
  DeliveryAreaInput,
  LoginCredentials,
  OrderPage,
  OrderPageRequest,
  ProductCreateInput,
  ProductInventoryRecord,
  ProductUpdate,
  StaffCreateInput,
  StaffMember,
  StoreConfig,
} from '../types/admin';
import { readStoredSession, SESSION_EXPIRED_EVENT, SESSION_STORAGE_KEY } from './session';

interface ListResponse<T> {
  items: T[];
  total: number;
}

interface ApiErrorResponse {
  message?: string;
  code?: string;
  requestId?: string;
}

interface RawAdminProduct {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description: string;
  story: string;
  unitLabel: string;
  imageUrl: string;
  isFeatured: boolean;
  active: boolean;
  skuId: string;
  unitPriceCents: number;
  stockQuantity: number;
}

interface RawDailyInventory {
  skuId: string;
  totalQuantity: number;
  remainingQuantity: number;
  reservedQuantity: number;
  soldQuantity: number;
  updatedAt: string;
}

interface RawStore {
  id: StoreId;
  name: string;
  addressText: string;
  contactPhone: string;
  businessHours: string;
  isOpen: boolean;
  acceptingOrders: boolean;
  estimatedMinutes: number;
  deliveryFeeCents: number;
  freeDeliveryThresholdCents: number | null;
  promotionThresholdCents: number | null;
  promotionDiscountCents: number;
}

interface RawDeliveryZone {
  id: string;
  name: string;
  city?: string;
  district?: string;
  addressKeyword?: string;
  minOrderCents: number;
  additionalFeeCents: number;
  active: boolean;
}

interface RawStaff {
  id: string;
  username: string;
  displayName: string;
  role: StaffMember['role'];
  status: 'ACTIVE' | 'DISABLED';
  createdAt?: string;
  updatedAt?: string;
}

interface RawAuditLog {
  id: string;
  actorId: string;
  actorRole: AuditLog['actorRole'];
  action: string;
  resource: string;
  resourceId: string;
  requestId?: string;
  createdAt: string;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

function queryString(values: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const query = params.toString();
  return query ? `?${query}` : '';
}

const businessTimeZone = (import.meta.env.VITE_BUSINESS_TIME_ZONE as string | undefined)?.trim() || 'Asia/Shanghai';

function currentBusinessDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: businessTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get('year')}-${values.get('month')}-${values.get('day')}`;
}

class HttpAdminApi implements AdminApi {
  private readonly productMeta = new Map<
    string,
    { storeId: StoreId; skuId: string; reservedQuantity: number; soldQuantity: number }
  >();
  private readonly storeConfigCache = new Map<StoreId, StoreConfig>();

  constructor(private readonly baseUrl: string) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const session = readStoredSession();
    const headers = new Headers(init?.headers);
    headers.set('Accept', 'application/json');
    if (init?.body) headers.set('Content-Type', 'application/json');
    if (session?.accessToken) {
      headers.set('Authorization', `Bearer ${session.accessToken}`);
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as ApiErrorResponse;
      if (response.status === 401 && session) {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      }
      throw new ApiRequestError(
        body.message ?? `请求失败（${response.status}）`,
        response.status,
        body.code,
        body.requestId,
      );
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  async login(credentials: LoginCredentials): Promise<AdminSession> {
    const response = await this.request<{
      accessToken: string;
      expiresIn: number;
      staff: {
        id: string;
        displayName: string;
        role: AdminSession['role'];
        storeId: StoreId;
      };
    }>('/v1/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    return {
      id: response.staff.id,
      name: response.staff.displayName,
      role: response.staff.role,
      storeId: response.staff.storeId,
      storeName: '希夷客栈·运营门店',
      avatarColor: response.staff.role === 'ADMIN' ? '#B8965A' : '#C94A32',
      accessToken: response.accessToken,
    };
  }

  async getDashboard(storeId: StoreId): Promise<DashboardSnapshot> {
    const orderPage = await this.listOrders(storeId, { page: 1, pageSize: 100 });
    const orders = orderPage.items;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const completed = orders.filter(
      (order) => order.status === 'COMPLETED' && new Date(order.createdAt) >= startOfToday,
    );
    return {
      metrics: {
        pendingAcceptance: orders.filter((order) => order.status === 'PAID_WAITING_ACCEPTANCE').length,
        preparing: orders.filter((order) => order.status === 'PREPARING').length,
        delivering: orders.filter((order) => order.status === 'DELIVERING').length,
        completedToday: completed.length,
        revenueTodayCents: completed.reduce((sum, order) => sum + order.payableCents, 0) as DashboardSnapshot['metrics']['revenueTodayCents'],
        averageFulfillmentMinutes: 0,
      },
      orders,
      scopeLabel: `当前查询窗口（最近 ${orders.length} / ${orderPage.total} 单）`,
      updatedAt: new Date().toISOString(),
    };
  }

  async listOrders(storeId: StoreId, request: OrderPageRequest): Promise<OrderPage> {
    const response = await this.request<ListResponse<OrderDetail> | OrderDetail[]>(
      `/v1/admin/orders${queryString({
        page: String(request.page),
        pageSize: String(request.pageSize),
        status: request.status,
        keyword: request.keyword,
        fulfillmentType: request.fulfillmentType,
        from: request.from,
        to: request.to,
      })}`,
    );
    const items = Array.isArray(response) ? response : response.items;
    return {
      items,
      total: Array.isArray(response) ? response.length : response.total,
      page: request.page,
      pageSize: request.pageSize,
    };
  }

  getOrder(orderId: string): Promise<AdminOrderDetail> {
    return this.request(`/v1/admin/orders/${orderId}`);
  }

  updateOrder(
    orderId: string,
    action: AdminOrderAction,
    reason?: string,
    courierName?: string,
    courierPhone?: string,
  ): Promise<AdminOrderDetail> {
    return this.request(`/v1/admin/orders/${orderId}/actions`, {
      method: 'POST',
      body: JSON.stringify({ action, reason, courierName, courierPhone }),
    });
  }

  async createRefund(orderId: string, input: CreateRefundRequest): Promise<AdminOrderDetail> {
    await this.request(`/v1/admin/orders/${orderId}/refunds`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return this.getOrder(orderId);
  }

  async getProducts(storeId: StoreId): Promise<ProductInventoryRecord[]> {
    const inventoryDate = currentBusinessDate();
    const [productResponse, inventoryResponse] = await Promise.all([
      this.request<ListResponse<RawAdminProduct>>(`/v1/admin/stores/${storeId}/products`),
      this.request<ListResponse<RawDailyInventory>>(
        `/v1/admin/stores/${storeId}/inventories${queryString({ date: inventoryDate })}`,
      ),
    ]);
    const inventories = new Map(inventoryResponse.items.map((item) => [item.skuId, item]));
    return productResponse.items.map((product) => {
      const inventory = inventories.get(product.skuId);
      this.productMeta.set(product.id, {
        storeId,
        skuId: product.skuId,
        reservedQuantity: inventory?.reservedQuantity ?? 0,
        soldQuantity: inventory?.soldQuantity ?? 0,
      });
      return {
        id: product.id as ProductInventoryRecord['id'],
        storeId,
        skuId: product.skuId as ProductInventoryRecord['skuId'],
        categoryId: product.categoryId,
        categoryName: product.categoryName,
        name: product.name,
        description: product.description,
        story: product.story,
        unitLabel: product.unitLabel,
        unitPriceCents: asMoneyCents(product.unitPriceCents),
        imageUrl: product.imageUrl,
        monthlySales: 0,
        isFeatured: product.isFeatured,
        availableQuantity: inventory?.remainingQuantity ?? product.stockQuantity,
        reservedQuantity: inventory?.reservedQuantity ?? 0,
        isAvailable: product.active,
        updatedAt: inventory?.updatedAt ?? new Date().toISOString(),
      };
    });
  }

  async createProduct(storeId: StoreId, input: ProductCreateInput): Promise<ProductInventoryRecord> {
    const created = await this.request<{ id: string }>(`/v1/admin/stores/${storeId}/products`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const products = await this.getProducts(storeId);
    const product = products.find((item) => item.id === created.id);
    if (!product) throw new Error('商品已创建，但无法重新读取默认 SKU 与库存。');
    return product;
  }

  async updateProduct(productId: string, input: ProductUpdate): Promise<ProductInventoryRecord> {
    const meta = this.productMeta.get(productId);
    const storeId = meta?.storeId ?? readStoredSession()?.storeId;
    if (!storeId) throw new Error('缺少门店身份，请重新登录。');
    const productInput = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.unitPriceCents !== undefined ? { unitPriceCents: input.unitPriceCents } : {}),
      ...(input.isAvailable !== undefined ? { active: input.isAvailable } : {}),
      ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
      ...(input.availableQuantity !== undefined ? { stockQuantity: input.availableQuantity } : {}),
    };
    await this.request(`/v1/admin/stores/${storeId}/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(productInput),
    });
    if (input.availableQuantity !== undefined && meta) {
      const totalQuantity = input.availableQuantity + meta.reservedQuantity + meta.soldQuantity;
      await this.request(`/v1/admin/stores/${storeId}/inventories/${meta.skuId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          inventoryDate: currentBusinessDate(),
          totalQuantity,
        }),
      });
    }
    const products = await this.getProducts(storeId);
    const product = products.find((item) => item.id === productId);
    if (!product) throw new Error('商品更新成功，但无法重新读取商品。');
    return product;
  }

  async getStoreConfig(storeId: StoreId): Promise<StoreConfig> {
    const canReadDeliveryZones = readStoredSession()?.role === 'ADMIN';
    const [store, zoneResponse] = await Promise.all([
      this.request<RawStore>(`/v1/admin/stores/${storeId}/config`),
      canReadDeliveryZones
        ? this.request<ListResponse<RawDeliveryZone>>(`/v1/admin/stores/${storeId}/delivery-zones`)
        : Promise.resolve({ items: [], total: 0 }),
    ]);
    const config: StoreConfig = {
      id: store.id,
      name: store.name,
      addressText: store.addressText,
      contactPhone: store.contactPhone,
      businessHours: store.businessHours,
      isOpen: store.isOpen,
      acceptingOrders: store.acceptingOrders,
      estimatedMinutes: store.estimatedMinutes,
      deliveryFeeCents: asMoneyCents(store.deliveryFeeCents),
      freeDeliveryThresholdCents:
        store.freeDeliveryThresholdCents === null ? null : asMoneyCents(store.freeDeliveryThresholdCents),
      deliveryAreas: zoneResponse.items.map((zone) => ({
        id: zone.id,
        name: zone.name,
        description: [zone.city, zone.district, zone.addressKeyword].filter(Boolean).join(' · ') || '服务端地址规则',
        district: zone.district ?? '',
        enabled: zone.active,
        deliveryFeeCents: asMoneyCents(store.deliveryFeeCents + zone.additionalFeeCents),
        minimumOrderCents: asMoneyCents(zone.minOrderCents),
      })),
      promotion: {
        enabled: store.promotionThresholdCents !== null && store.promotionDiscountCents > 0,
        thresholdCents: asMoneyCents(store.promotionThresholdCents ?? 0),
        discountCents: asMoneyCents(store.promotionDiscountCents),
      },
    };
    this.storeConfigCache.set(storeId, structuredClone(config));
    return config;
  }

  async updateStoreConfig(storeId: StoreId, input: StoreConfig): Promise<StoreConfig> {
    await this.request(`/v1/admin/stores/${storeId}/config`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: input.name,
        addressText: input.addressText,
        contactPhone: input.contactPhone,
        businessHours: input.businessHours,
        isOpen: input.isOpen,
        acceptingOrders: input.acceptingOrders,
        estimatedMinutes: input.estimatedMinutes,
        deliveryFeeCents: input.deliveryFeeCents,
        freeDeliveryThresholdCents: input.freeDeliveryThresholdCents,
        promotionThresholdCents: input.promotion.enabled ? input.promotion.thresholdCents : null,
        promotionDiscountCents: input.promotion.enabled ? input.promotion.discountCents : 0,
      }),
    });
    const previousConfig = this.storeConfigCache.get(storeId);
    const changedAreas = input.deliveryAreas.filter((area) => {
      const previousArea = previousConfig?.deliveryAreas.find((item) => item.id === area.id);
      return !previousArea ||
        previousArea.enabled !== area.enabled ||
        previousConfig?.deliveryFeeCents !== input.deliveryFeeCents;
    });
    await Promise.all(
      changedAreas.map((area) =>
        this.request(`/v1/admin/stores/${storeId}/delivery-zones/${area.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            active: area.enabled,
            additionalFeeCents: Math.max(0, area.deliveryFeeCents - input.deliveryFeeCents),
          }),
        }),
      ),
    );
    return this.getStoreConfig(storeId);
  }

  async createDeliveryArea(storeId: StoreId, input: DeliveryAreaInput): Promise<DeliveryArea> {
    const raw = await this.request<RawDeliveryZone>(`/v1/admin/stores/${storeId}/delivery-zones`, {
      method: 'POST',
      body: JSON.stringify(await this.deliveryAreaPayload(storeId, input)),
    });
    return this.presentDeliveryArea(storeId, raw);
  }

  async updateDeliveryArea(storeId: StoreId, areaId: string, input: DeliveryAreaInput): Promise<DeliveryArea> {
    const raw = await this.request<RawDeliveryZone>(`/v1/admin/stores/${storeId}/delivery-zones/${areaId}`, {
      method: 'PATCH',
      body: JSON.stringify(await this.deliveryAreaPayload(storeId, input)),
    });
    return this.presentDeliveryArea(storeId, raw);
  }

  private async deliveryAreaPayload(storeId: StoreId, input: DeliveryAreaInput): Promise<Record<string, unknown>> {
    const store = this.storeConfigCache.get(storeId) ?? await this.getStoreConfig(storeId);
    if (input.deliveryFeeCents < store.deliveryFeeCents) {
      throw new Error('区域配送费不能低于门店基础配送费。');
    }
    return {
      name: input.name,
      district: input.district,
      minOrderCents: input.minimumOrderCents,
      additionalFeeCents: input.deliveryFeeCents - store.deliveryFeeCents,
      active: input.enabled,
    };
  }

  private presentDeliveryArea(storeId: StoreId, zone: RawDeliveryZone): DeliveryArea {
    const baseDeliveryFeeCents = this.storeConfigCache.get(storeId)?.deliveryFeeCents ?? asMoneyCents(0);
    return {
      id: zone.id,
      name: zone.name,
      description: [zone.city, zone.district, zone.addressKeyword].filter(Boolean).join(' · ') || '服务端地址规则',
      district: zone.district ?? '',
      enabled: zone.active,
      deliveryFeeCents: asMoneyCents(baseDeliveryFeeCents + zone.additionalFeeCents),
      minimumOrderCents: asMoneyCents(zone.minOrderCents),
    };
  }

  async getStaff(storeId: StoreId): Promise<StaffMember[]> {
    const response = await this.request<ListResponse<RawStaff>>('/v1/admin/staff?pageSize=100');
    return response.items.map((member) => ({
      id: member.id,
      username: member.username,
      name: member.displayName,
      phoneMasked: member.username,
      role: member.role,
      enabled: member.status === 'ACTIVE',
      lastActiveAt: member.updatedAt,
      createdAt: member.createdAt ?? new Date().toISOString(),
    }));
  }

  createStaff(storeId: StoreId, input: StaffCreateInput): Promise<StaffMember> {
    return this.request<RawStaff>('/v1/admin/staff', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((member) => ({
      id: member.id,
      username: member.username,
      name: member.displayName,
      phoneMasked: member.username,
      role: member.role,
      enabled: member.status === 'ACTIVE',
      createdAt: member.createdAt ?? new Date().toISOString(),
    }));
  }

  updateStaff(staffId: string, input: Pick<StaffMember, 'enabled' | 'role'>): Promise<StaffMember> {
    return this.request<RawStaff>(`/v1/admin/staff/${staffId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: input.role, status: input.enabled ? 'ACTIVE' : 'DISABLED' }),
    }).then((member) => ({
      id: member.id,
      username: member.username,
      name: member.displayName,
      phoneMasked: member.username,
      role: member.role,
      enabled: member.status === 'ACTIVE',
      createdAt: member.createdAt ?? new Date().toISOString(),
    }));
  }

  async getAuditLogs(storeId: StoreId): Promise<AuditLog[]> {
    const response = await this.request<ListResponse<RawAuditLog>>('/v1/admin/audit-logs?pageSize=100');
    return response.items.map((log) => ({
      id: log.id,
      actorName: log.actorId === readStoredSession()?.id ? readStoredSession()?.name ?? log.actorId : log.actorId,
      actorRole: log.actorRole,
      action: log.action,
      resource: `${log.resource} · ${log.resourceId}`,
      detail: '查看变更前后数据请使用服务端审计详情接口。',
      createdAt: log.createdAt,
      requestId: log.requestId ?? '—',
    }));
  }

  getCatalog(storeId: StoreId): Promise<CatalogResponse> {
    return this.request(`/v1/stores/${storeId}/catalog`);
  }
}

function withNetworkFallback(primary: AdminApi, fallback: AdminApi): AdminApi {
  return new Proxy(primary, {
    get(target, property, receiver) {
      const primaryValue = Reflect.get(target, property, receiver);
      if (typeof primaryValue !== 'function') return primaryValue;
      return async (...args: unknown[]) => {
        try {
          return await primaryValue.apply(target, args);
        } catch (error) {
          if (error instanceof ApiRequestError) throw error;
          const fallbackValue = Reflect.get(fallback, property, fallback);
          if (typeof fallbackValue !== 'function') throw error;
          return fallbackValue.apply(fallback, args);
        }
      };
    },
  }) as AdminApi;
}

const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '');
const enableFallback = import.meta.env.VITE_ENABLE_MOCK_FALLBACK !== 'false';
const mockApi = new MockAdminApi();

export const adminApi: AdminApi = baseUrl
  ? enableFallback
    ? withNetworkFallback(new HttpAdminApi(baseUrl), mockApi)
    : new HttpAdminApi(baseUrl)
  : mockApi;

export const apiMode = baseUrl ? (enableFallback ? 'API · 网络失败时回退演示数据' : 'API') : '演示数据';
export const usesMockData = !baseUrl;
