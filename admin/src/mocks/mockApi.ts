import {
  AdminOrderAction,
  OrderStatus,
  PaymentStatus,
  StaffRole,
  asMoneyCents,
  type CatalogResponse,
  type CreateRefundRequest,
  type StoreId,
} from '@xiyi/contracts';
import { actionMeta, getAvailableOrderActions, nextOrderStatus } from '../lib/order';
import type {
  AdminApi,
  AuditLog,
  AdminSession,
  DeliveryAreaInput,
  LoginCredentials,
  OrderPageRequest,
  ProductCreateInput,
  ProductInventoryRecord,
  ProductUpdate,
  StaffCreateInput,
  StaffMember,
  StoreConfig,
} from '../types/admin';
import {
  mockAuditLogs,
  mockOrders,
  mockProducts,
  mockStaff,
  mockStoreConfig,
} from './data';

const clone = <T,>(value: T): T => structuredClone(value);
const wait = (milliseconds = 220): Promise<void> =>
  new Promise((resolve) => window.setTimeout(resolve, milliseconds));

export class MockAdminApi implements AdminApi {
  private orders = clone(mockOrders);
  private products = clone(mockProducts);
  private store = clone(mockStoreConfig);
  private staff = clone(mockStaff);
  private auditLogs = clone(mockAuditLogs);

  async login(credentials: LoginCredentials): Promise<AdminSession> {
    await wait();
    if (!credentials.username.trim() || !credentials.password) throw new Error('请输入账号和密码。');
    const role = credentials.username.toLowerCase().includes('operator')
      ? StaffRole.STORE_OPERATOR
      : StaffRole.ADMIN;
    return {
      id: role === StaffRole.ADMIN ? 'staff-admin' : 'staff-operator',
      name: role === StaffRole.ADMIN ? '林知远' : '顾清禾',
      role,
      storeId: this.store.id,
      storeName: this.store.name,
      avatarColor: role === StaffRole.ADMIN ? '#B8965A' : '#C94A32',
      accessToken: `mock.${crypto.randomUUID()}`,
    };
  }

  async getDashboard(storeId: StoreId) {
    await wait();
    const orders = this.orders.filter((order) => order.storeId === storeId);
    const completed = orders.filter((order) => order.status === OrderStatus.COMPLETED);
    return clone({
      metrics: {
        pendingAcceptance: orders.filter((order) => order.status === OrderStatus.PAID_WAITING_ACCEPTANCE).length,
        preparing: orders.filter((order) => order.status === OrderStatus.PREPARING).length,
        delivering: orders.filter((order) => order.status === OrderStatus.DELIVERING).length,
        completedToday: completed.length,
        revenueTodayCents: asMoneyCents(completed.reduce((sum, order) => sum + order.payableCents, 0)),
        averageFulfillmentMinutes: 31,
      },
      orders,
      scopeLabel: `当前查询窗口（最近 ${orders.length} / ${orders.length} 单）`,
      updatedAt: new Date().toISOString(),
    });
  }

  async listOrders(storeId: StoreId, request: OrderPageRequest) {
    await wait();
    const keyword = request.keyword?.trim().toLowerCase();
    const items = this.orders
      .filter((order) => order.storeId === storeId)
      .filter((order) => !request.status || order.status === request.status)
      .filter((order) => !request.fulfillmentType || order.fulfillmentType === request.fulfillmentType)
      .filter((order) => !request.from || order.createdAt >= request.from)
      .filter((order) => !request.to || order.createdAt <= request.to)
      .filter(
        (order) =>
          !keyword ||
          order.orderNumber.toLowerCase().includes(keyword) ||
          order.contactName.toLowerCase().includes(keyword) ||
          order.items.some((item) => item.name.toLowerCase().includes(keyword)),
      )
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    const start = (request.page - 1) * request.pageSize;
    return clone({
      items: items.slice(start, start + request.pageSize),
      total: items.length,
      page: request.page,
      pageSize: request.pageSize,
    });
  }

  async getOrder(orderId: string) {
    await wait(120);
    const order = this.orders.find((item) => item.id === orderId);
    if (!order) throw new Error('订单不存在或已被删除。');
    return clone({
      ...order,
      contactPhone: order.contactPhoneMasked.replace('****', '0000'),
    });
  }

  async updateOrder(
    orderId: string,
    action: AdminOrderAction,
    reason?: string,
    courierName?: string,
    courierPhone?: string,
  ) {
    await wait(320);
    const order = this.orders.find((item) => item.id === orderId);
    if (!order) throw new Error('订单不存在或已被删除。');
    if (!getAvailableOrderActions(order.status, order.fulfillmentType).includes(action)) {
      throw new Error('订单状态已变化，请刷新后重试。');
    }
    if (action === AdminOrderAction.DISPATCH && (!courierName || !courierPhone)) {
      throw new Error('开始配送前必须填写配送员姓名和电话。');
    }
    order.status = nextOrderStatus(action, order.fulfillmentType);
    if (action === AdminOrderAction.REJECT) order.paymentStatus = PaymentStatus.REFUNDING;
    order.events.push({
      id: `event-${crypto.randomUUID()}`,
      type: action,
      title: actionMeta[action].label,
      detail: reason,
      createdAt: new Date().toISOString(),
    });
    if (action === AdminOrderAction.DISPATCH && courierName && courierPhone) {
      order.courier = {
        name: courierName,
        phoneMasked: courierPhone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2'),
      };
    }
    this.recordAudit(action, `订单 ${order.orderNumber}`, reason ?? actionMeta[action].label);
    return clone({
      ...order,
      contactPhone: order.contactPhoneMasked.replace('****', '0000'),
    });
  }

  async createRefund(orderId: string, input: CreateRefundRequest) {
    await wait(420);
    const order = this.orders.find((item) => item.id === orderId);
    if (!order) throw new Error('订单不存在或已被删除。');
    if (input.amountCents > order.payableCents) throw new Error('退款金额不能超过订单实付金额。');
    order.status = OrderStatus.REFUNDING;
    order.paymentStatus = PaymentStatus.REFUNDING;
    order.events.push({
      id: `event-${crypto.randomUUID()}`,
      type: 'REFUND_REQUESTED',
      title: '已发起退款',
      detail: `${input.reason} · ¥${(input.amountCents / 100).toFixed(2)}`,
      createdAt: new Date().toISOString(),
    });
    this.recordAudit('REFUND_REQUESTED', `订单 ${order.orderNumber}`, input.reason);
    return clone({
      ...order,
      contactPhone: order.contactPhoneMasked.replace('****', '0000'),
    });
  }

  async getProducts(storeId: StoreId) {
    await wait();
    return clone(this.products.filter((product) => product.storeId === storeId));
  }

  async createProduct(storeId: StoreId, input: ProductCreateInput) {
    await wait(260);
    const categoryName = this.products.find((item) => item.categoryId === input.categoryId)?.categoryName;
    if (!categoryName) throw new Error('商品分类不存在。');
    const id = `prod-${crypto.randomUUID()}`;
    const product: ProductInventoryRecord = {
      id: id as ProductInventoryRecord['id'],
      storeId,
      skuId: `sku-${crypto.randomUUID()}` as ProductInventoryRecord['skuId'],
      categoryId: input.categoryId,
      categoryName,
      name: input.name,
      description: input.description,
      story: input.story,
      unitLabel: input.unitLabel,
      unitPriceCents: input.unitPriceCents,
      imageUrl: input.imageUrl,
      monthlySales: 0,
      isFeatured: input.isFeatured,
      availableQuantity: input.stockQuantity,
      reservedQuantity: 0,
      isAvailable: input.active,
      updatedAt: new Date().toISOString(),
    };
    this.products.unshift(product);
    this.recordAudit('PRODUCT_CREATED', product.name, '新增商品、默认 SKU 与初始库存');
    return clone(product);
  }

  async updateProduct(productId: string, input: ProductUpdate) {
    await wait(260);
    const product = this.products.find((item) => item.id === productId);
    if (!product) throw new Error('商品不存在或已被删除。');
    Object.assign(product, input, { updatedAt: new Date().toISOString() });
    this.recordAudit('INVENTORY_UPDATED', product.name, '更新商品库存或销售状态');
    return clone(product);
  }

  async getStoreConfig(storeId: StoreId) {
    await wait();
    if (this.store.id !== storeId) throw new Error('门店不存在。');
    return clone(this.store);
  }

  async updateStoreConfig(storeId: StoreId, input: StoreConfig) {
    await wait(360);
    if (this.store.id !== storeId) throw new Error('门店不存在。');
    this.store = clone(input);
    this.recordAudit('STORE_CONFIG_UPDATED', input.name, '更新门店营业或配送配置');
    return clone(this.store);
  }

  async createDeliveryArea(storeId: StoreId, input: DeliveryAreaInput) {
    await wait(260);
    if (this.store.id !== storeId) throw new Error('门店不存在。');
    if (input.deliveryFeeCents < this.store.deliveryFeeCents) {
      throw new Error('区域配送费不能低于门店基础配送费。');
    }
    const area = {
      id: `area-${crypto.randomUUID()}`,
      name: input.name,
      district: input.district,
      description: input.district,
      enabled: input.enabled,
      deliveryFeeCents: input.deliveryFeeCents,
      minimumOrderCents: input.minimumOrderCents,
    };
    this.store.deliveryAreas.push(area);
    this.recordAudit('DELIVERY_ZONE_CREATED', area.name, '新增配送区域');
    return clone(area);
  }

  async updateDeliveryArea(storeId: StoreId, areaId: string, input: DeliveryAreaInput) {
    await wait(220);
    if (this.store.id !== storeId) throw new Error('门店不存在。');
    if (input.deliveryFeeCents < this.store.deliveryFeeCents) {
      throw new Error('区域配送费不能低于门店基础配送费。');
    }
    const area = this.store.deliveryAreas.find((item) => item.id === areaId);
    if (!area) throw new Error('配送区域不存在。');
    Object.assign(area, input, { description: input.district });
    this.recordAudit('DELIVERY_ZONE_UPDATED', area.name, '更新配送区域');
    return clone(area);
  }

  async getStaff() {
    await wait();
    return clone(this.staff);
  }

  async createStaff(_storeId: StoreId, input: StaffCreateInput) {
    await wait(260);
    const member: StaffMember = {
      id: `staff-${crypto.randomUUID()}`,
      username: input.username,
      name: input.displayName,
      phoneMasked: input.username,
      role: input.role,
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    this.staff.unshift(member);
    this.recordAudit('STAFF_CREATED', member.name, '新增员工账号');
    return clone(member);
  }

  async updateStaff(staffId: string, input: Pick<StaffMember, 'enabled' | 'role'>) {
    await wait(220);
    const member = this.staff.find((item) => item.id === staffId);
    if (!member) throw new Error('员工不存在。');
    Object.assign(member, input);
    this.recordAudit('STAFF_UPDATED', member.name, '调整员工权限或状态');
    return clone(member);
  }

  async getAuditLogs() {
    await wait();
    return clone(this.auditLogs);
  }

  async getCatalog(storeId: StoreId): Promise<CatalogResponse> {
    const products = await this.getProducts(storeId);
    return {
      store: {
        id: this.store.id,
        name: this.store.name,
        slogan: '一笼手作，一席烟火',
        addressText: this.store.addressText,
        contactPhone: this.store.contactPhone,
        businessHours: this.store.businessHours,
        isOpen: this.store.isOpen,
        acceptingOrders: this.store.acceptingOrders,
        estimatedMinutes: this.store.estimatedMinutes,
        deliveryFeeCents: this.store.deliveryFeeCents,
        freeDeliveryThresholdCents: this.store.freeDeliveryThresholdCents,
      },
      categories: [...new Map(products.map((product) => [product.categoryId, product.categoryName])).entries()].map(
        ([id, name]) => ({ id, name }),
      ),
      products,
      promotion: this.store.promotion.enabled
        ? {
            thresholdCents: this.store.promotion.thresholdCents,
            discountCents: this.store.promotion.discountCents,
            label: `满${this.store.promotion.thresholdCents / 100}减${this.store.promotion.discountCents / 100}`,
          }
        : null,
    };
  }

  private recordAudit(action: string, resource: string, detail: string): void {
    const log: AuditLog = {
      id: `audit-${crypto.randomUUID()}`,
      actorName: '当前开发身份',
      actorRole: StaffRole.ADMIN,
      action,
      resource,
      detail,
      createdAt: new Date().toISOString(),
      requestId: `req_mock_${crypto.randomUUID().slice(0, 8)}`,
    };
    this.auditLogs.unshift(log);
  }
}
