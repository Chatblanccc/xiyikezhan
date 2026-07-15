import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AdminOrderAction,
  FulfillmentType,
  OrderStatus,
  StaffRole,
  type OrderDetail,
} from '@xiyi/contracts';
import { transitionOrder } from '@xiyi/domain';
import { Prisma, type StaffStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ApiError } from '../common/http-error.js';
import { currentRequestId } from '../common/request-context.js';
import { businessDate } from '../common/date.js';
import type { StaffPrincipal } from '../auth/auth.types.js';
import { orderDetailInclude, presentOrder } from '../orders/order.presenter.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AdminActionDto,
  AdminLoginDto,
  AdminOrderQueryDto,
  AdminRefundDto,
  CreateDeliveryZoneDto,
  CreateProductDto,
  CreateStaffDto,
  PaginationDto,
  UpdateDeliveryZoneDto,
  UpdateInventoryDto,
  UpdateProductDto,
  UpdateStaffDto,
  UpdateStoreConfigDto,
} from './admin.dto.js';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly config: ConfigService,
  ) {}

  async login(input: AdminLoginDto): Promise<{ accessToken: string; expiresIn: number; staff: StaffPrincipal & { displayName: string } }> {
    const staff = await this.prisma.staff.findUnique({ where: { username: input.username } });
    if (!staff || staff.status !== 'ACTIVE' || !staff.passwordHash || !await bcrypt.compare(input.password, staff.passwordHash)) {
      throw new ApiError('INVALID_CREDENTIALS', '用户名或密码错误。', HttpStatus.UNAUTHORIZED);
    }
    const expiresIn = 12 * 60 * 60;
    const accessToken = jwt.sign(
      { type: 'staff', storeId: staff.storeId, role: staff.role },
      this.config.getOrThrow<string>('ADMIN_JWT_SECRET'),
      { subject: staff.id, expiresIn },
    );
    return { accessToken, expiresIn, staff: { id: staff.id, storeId: staff.storeId, role: staff.role, displayName: staff.displayName } };
  }

  async listOrders(staff: StaffPrincipal, query: AdminOrderQueryDto): Promise<{ items: OrderDetail[]; total: number }> {
    const createdAt = query.from || query.to ? {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lt: this.exclusiveUpperDate(query.to) } : {}),
    } : undefined;
    const where: Prisma.OrderWhereInput = {
      storeId: staff.storeId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.fulfillmentType ? { fulfillmentType: query.fulfillmentType } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(query.keyword ? {
        OR: [
          { orderNumber: { contains: query.keyword } },
          { contactName: { contains: query.keyword } },
          { contactPhone: { contains: query.keyword } },
          { items: { some: { name: { contains: query.keyword } } } },
        ],
      } : {}),
    };
    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderDetailInclude,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);
    return { items: orders.map(presentOrder), total };
  }

  async getOrder(staff: StaffPrincipal, orderId: string): Promise<OrderDetail & { contactPhone: string }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, storeId: staff.storeId },
      include: orderDetailInclude,
    });
    if (!order) throw new ApiError('ORDER_NOT_FOUND', '订单不存在。', HttpStatus.NOT_FOUND);
    return { ...presentOrder(order), contactPhone: order.contactPhone };
  }

  async actOnOrder(staff: StaffPrincipal, orderId: string, input: AdminActionDto): Promise<OrderDetail & { contactPhone: string }> {
    if (input.action === AdminOrderAction.REJECT) {
      if (!input.reason) throw new ApiError('REASON_REQUIRED', '拒单必须填写原因。', HttpStatus.BAD_REQUEST);
      const order = await this.prisma.order.findFirst({ where: { id: orderId, storeId: staff.storeId } });
      if (!order || order.status !== OrderStatus.PAID_WAITING_ACCEPTANCE) {
        throw new ApiError('INVALID_ORDER_TRANSITION', '当前状态不能拒单。', HttpStatus.CONFLICT);
      }
      const refund = await this.payments.requestRefund(
        orderId,
        undefined,
        `门店拒单：${input.reason}`,
        staff.id,
        [OrderStatus.PAID_WAITING_ACCEPTANCE],
      );
      await this.writeAudit(
        staff,
        'ORDER_REJECT',
        'order',
        orderId,
        { status: order.status },
        { refundId: refund.id, refundStatus: refund.status, reason: input.reason },
      );
      if (refund.status === 'FAILED') {
        throw new ApiError('REFUND_FAILED', '拒单退款未被支付渠道接受，请在退款管理中重试。', HttpStatus.BAD_GATEWAY);
      }
      return this.getOrder(staff, orderId);
    }

    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, storeId: staff.storeId },
        include: { items: true, fulfillment: true },
      });
      if (!order) throw new ApiError('ORDER_NOT_FOUND', '订单不存在。', HttpStatus.NOT_FOUND);
      let target: OrderStatus;
      try {
        target = transitionOrder(order.status as OrderStatus, input.action, order.fulfillmentType as FulfillmentType);
      } catch (error) {
        throw new ApiError('INVALID_ORDER_TRANSITION', (error as Error).message, HttpStatus.CONFLICT);
      }
      if (input.action === AdminOrderAction.DISPATCH && (!input.courierName || !input.courierPhone)) {
        throw new ApiError('COURIER_REQUIRED', '开始配送前必须填写配送员姓名和电话。', HttpStatus.BAD_REQUEST);
      }
      const transitioned = await tx.order.updateMany({
        where: { id: orderId, status: order.status },
        data: { status: target },
      });
      if (transitioned.count !== 1) {
        throw new ApiError('ORDER_STATE_CHANGED', '订单状态已变化，请刷新后重试。', HttpStatus.CONFLICT);
      }
      if (input.action === AdminOrderAction.DISPATCH) {
        await tx.fulfillment.update({
          where: { orderId },
          data: { courierName: input.courierName, courierPhone: input.courierPhone, dispatchedAt: new Date() },
        });
      }
      if (input.action === AdminOrderAction.COMPLETE) {
        await tx.fulfillment.update({ where: { orderId }, data: { completedAt: new Date() } });
        for (const item of order.items) {
          await tx.dailyInventory.updateMany({
            where: { storeId: order.storeId, skuId: item.skuId, inventoryDate: order.businessDate, reservedQuantity: { gte: item.quantity } },
            data: {
              reservedQuantity: { decrement: item.quantity },
              soldQuantity: { increment: item.quantity },
              version: { increment: 1 },
            },
          });
        }
      }
      await tx.orderEvent.create({
        data: {
          orderId,
          type: `ADMIN_${input.action}`,
          title: this.actionTitle(input.action, order.fulfillmentType as FulfillmentType),
          detail: input.reason,
          actorId: staff.id,
        },
      });
      await tx.auditLog.create({
        data: {
          storeId: staff.storeId,
          actorId: staff.id,
          actorRole: staff.role,
          action: `ORDER_${input.action}`,
          resource: 'order',
          resourceId: orderId,
          beforeData: this.json({ status: order.status }),
          afterData: this.json({ status: target }),
          requestId: currentRequestId(),
        },
      });
    });
    return this.getOrder(staff, orderId);
  }

  async refund(staff: StaffPrincipal, orderId: string, input: AdminRefundDto): Promise<{ id: string; status: string }> {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, storeId: staff.storeId } });
    if (!order) throw new ApiError('ORDER_NOT_FOUND', '订单不存在。', HttpStatus.NOT_FOUND);
    const result = await this.payments.requestRefund(orderId, input.amountCents, input.reason, staff.id);
    await this.writeAudit(staff, 'ORDER_REFUND', 'order', orderId, order, { refundId: result.id, amountCents: input.amountCents });
    return result;
  }

  async getStore(staff: StaffPrincipal, storeId: string): Promise<Record<string, unknown>> {
    this.assertStore(staff, storeId);
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new ApiError('STORE_NOT_FOUND', '门店不存在。', HttpStatus.NOT_FOUND);
    return store;
  }

  async updateStore(staff: StaffPrincipal, storeId: string, input: UpdateStoreConfigDto): Promise<Record<string, unknown>> {
    this.assertStore(staff, storeId);
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.store.findUnique({ where: { id: storeId } });
      if (!before) throw new ApiError('STORE_NOT_FOUND', '门店不存在。', HttpStatus.NOT_FOUND);
      const after = await tx.store.update({ where: { id: storeId }, data: input });
      await tx.auditLog.create({ data: this.auditCreateData(staff, 'STORE_UPDATE', 'store', storeId, before, after) });
      return after;
    });
  }

  async listProducts(staff: StaffPrincipal, storeId: string): Promise<{ items: Record<string, unknown>[]; total: number }> {
    this.assertStore(staff, storeId);
    const products = await this.prisma.product.findMany({
      where: { storeId }, include: { category: true, skus: { where: { isDefault: true }, take: 1 } }, orderBy: { sortOrder: 'asc' },
    });
    const items = products.map((product) => ({
      id: product.id,
      categoryId: product.categoryId,
      categoryName: product.category.name,
      name: product.name,
      description: product.description,
      story: product.story,
      unitLabel: product.unitLabel,
      imageUrl: product.imageUrl,
      isFeatured: product.isFeatured,
      active: product.active,
      sortOrder: product.sortOrder,
      skuId: product.skus[0]?.id,
      unitPriceCents: product.skus[0]?.unitPriceCents,
      stockQuantity: product.skus[0]?.stockQuantity,
    }));
    return { items, total: items.length };
  }

  async createProduct(staff: StaffPrincipal, storeId: string, input: CreateProductDto): Promise<Record<string, unknown>> {
    this.assertStore(staff, storeId);
    const category = await this.prisma.category.findFirst({ where: { id: input.categoryId, storeId } });
    if (!category) throw new ApiError('CATEGORY_NOT_FOUND', '商品分类不存在。', HttpStatus.BAD_REQUEST);
    const { unitPriceCents, stockQuantity, ...productInput } = input;
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: { storeId, ...productInput, skus: { create: { unitPriceCents, stockQuantity, isDefault: true } } },
        include: { skus: true },
      });
      await tx.auditLog.create({ data: this.auditCreateData(staff, 'PRODUCT_CREATE', 'product', product.id, null, product) });
      return product;
    });
  }

  async updateProduct(staff: StaffPrincipal, storeId: string, productId: string, input: UpdateProductDto): Promise<Record<string, unknown>> {
    this.assertStore(staff, storeId);
    const before = await this.prisma.product.findFirst({ where: { id: productId, storeId }, include: { skus: { where: { isDefault: true }, take: 1 } } });
    if (!before) throw new ApiError('PRODUCT_NOT_FOUND', '商品不存在。', HttpStatus.NOT_FOUND);
    const { id: _id, unitPriceCents, stockQuantity, ...productInput } = input;
    const after = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.update({ where: { id: productId }, data: productInput });
      if (unitPriceCents !== undefined || stockQuantity !== undefined) {
        const sku = before.skus[0];
        if (!sku) throw new ApiError('SKU_NOT_FOUND', '默认规格不存在。', HttpStatus.CONFLICT);
        await tx.sku.update({
          where: { id: sku.id },
          data: { ...(unitPriceCents !== undefined ? { unitPriceCents } : {}), ...(stockQuantity !== undefined ? { stockQuantity } : {}) },
        });
      }
      await tx.auditLog.create({ data: this.auditCreateData(staff, 'PRODUCT_UPDATE', 'product', productId, before, product) });
      return product;
    });
    return after;
  }

  async listInventories(staff: StaffPrincipal, storeId: string, inventoryDate?: string): Promise<{ items: unknown[]; total: number }> {
    this.assertStore(staff, storeId);
    const date = inventoryDate ? this.parseDate(inventoryDate) : businessDate();
    const items = await this.prisma.dailyInventory.findMany({
      where: { storeId, inventoryDate: date },
      include: { sku: { include: { product: true } } },
      orderBy: { skuId: 'asc' },
    });
    return { items, total: items.length };
  }

  async updateInventory(staff: StaffPrincipal, storeId: string, skuId: string, input: UpdateInventoryDto): Promise<Record<string, unknown>> {
    this.assertStore(staff, storeId);
    const sku = await this.prisma.sku.findFirst({ where: { id: skuId, product: { storeId } } });
    if (!sku) throw new ApiError('SKU_NOT_FOUND', '规格不存在。', HttpStatus.NOT_FOUND);
    const date = this.parseDate(input.inventoryDate);
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const current = await tx.dailyInventory.findUnique({
          where: { storeId_skuId_inventoryDate: { storeId, skuId, inventoryDate: date } },
        });
        const committed = (current?.reservedQuantity ?? 0) + (current?.soldQuantity ?? 0);
        if (input.totalQuantity < committed) {
          throw new ApiError('INVENTORY_BELOW_COMMITTED', '总库存不能低于已售与已预留数量。', HttpStatus.CONFLICT, { committedQuantity: committed });
        }
        if (!current) {
          const after = await tx.dailyInventory.create({
            data: { storeId, skuId, inventoryDate: date, totalQuantity: input.totalQuantity, remainingQuantity: input.totalQuantity },
          });
          await tx.auditLog.create({ data: this.auditCreateData(staff, 'INVENTORY_UPDATE', 'inventory', after.id, null, after) });
          return { before: current, after };
        }
        const updated = await tx.dailyInventory.updateMany({
          where: { id: current.id, version: current.version },
          data: {
            totalQuantity: input.totalQuantity,
            remainingQuantity: input.totalQuantity - committed,
            version: { increment: 1 },
          },
        });
        if (updated.count !== 1) {
          throw new ApiError('INVENTORY_CHANGED', '库存已被其他订单或操作更新，请刷新后重试。', HttpStatus.CONFLICT);
        }
        const after = await tx.dailyInventory.findUniqueOrThrow({ where: { id: current.id } });
        await tx.auditLog.create({ data: this.auditCreateData(staff, 'INVENTORY_UPDATE', 'inventory', after.id, current, after) });
        return { before: current, after };
      });
      return result.after;
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ApiError('INVENTORY_CHANGED', '库存已被其他订单或操作更新，请刷新后重试。', HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  async listZones(staff: StaffPrincipal, storeId: string): Promise<{ items: unknown[]; total: number }> {
    this.assertStore(staff, storeId);
    const items = await this.prisma.deliveryZone.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' } });
    return { items, total: items.length };
  }

  async createZone(staff: StaffPrincipal, storeId: string, input: CreateDeliveryZoneDto): Promise<Record<string, unknown>> {
    this.assertStore(staff, storeId);
    return this.prisma.$transaction(async (tx) => {
      const zone = await tx.deliveryZone.create({ data: { storeId, ...input } });
      await tx.auditLog.create({ data: this.auditCreateData(staff, 'DELIVERY_ZONE_CREATE', 'delivery-zone', zone.id, null, zone) });
      return zone;
    });
  }

  async updateZone(staff: StaffPrincipal, storeId: string, zoneId: string, input: UpdateDeliveryZoneDto): Promise<Record<string, unknown>> {
    this.assertStore(staff, storeId);
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.deliveryZone.findFirst({ where: { id: zoneId, storeId } });
      if (!before) throw new ApiError('DELIVERY_ZONE_NOT_FOUND', '配送区域不存在。', HttpStatus.NOT_FOUND);
      const after = await tx.deliveryZone.update({ where: { id: zoneId }, data: input });
      await tx.auditLog.create({ data: this.auditCreateData(staff, 'DELIVERY_ZONE_UPDATE', 'delivery-zone', zoneId, before, after) });
      return after;
    });
  }

  async listStaff(staff: StaffPrincipal, query: PaginationDto): Promise<{ items: unknown[]; total: number }> {
    const where = { storeId: staff.storeId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.staff.findMany({ where, select: { id: true, username: true, displayName: true, role: true, status: true, createdAt: true, updatedAt: true }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
      this.prisma.staff.count({ where }),
    ]);
    return { items, total };
  }

  async createStaff(actor: StaffPrincipal, input: CreateStaffDto): Promise<Record<string, unknown>> {
    const { password, role, ...rest } = input;
    const passwordHash = await bcrypt.hash(password, 12);
    return this.prisma.$transaction(async (tx) => {
      const staff = await tx.staff.create({
        data: { ...rest, storeId: actor.storeId, role, passwordHash },
        select: { id: true, username: true, displayName: true, role: true, status: true },
      });
      await tx.auditLog.create({ data: this.auditCreateData(actor, 'STAFF_CREATE', 'staff', staff.id, null, staff) });
      return staff;
    });
  }

  async updateStaff(actor: StaffPrincipal, staffId: string, input: UpdateStaffDto): Promise<Record<string, unknown>> {
    if (actor.id === staffId && input.status === 'DISABLED') {
      throw new ApiError('CANNOT_DISABLE_SELF', '不能停用当前登录账号。', HttpStatus.CONFLICT);
    }
    const { password, role, status, ...rest } = input;
    const passwordHash = password ? await bcrypt.hash(password, 12) : undefined;
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.staff.findFirst({ where: { id: staffId, storeId: actor.storeId } });
      if (!before) throw new ApiError('STAFF_NOT_FOUND', '员工不存在。', HttpStatus.NOT_FOUND);
      const removesActiveAdmin = before.role === StaffRole.ADMIN
        && before.status === 'ACTIVE'
        && (role === StaffRole.STORE_OPERATOR || status === 'DISABLED');
      if (removesActiveAdmin) {
        const activeAdmins = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM Staff
          WHERE storeId = ${actor.storeId} AND role = 'ADMIN' AND status = 'ACTIVE'
          FOR UPDATE
        `;
        if (activeAdmins.length <= 1) {
          throw new ApiError('LAST_ADMIN_REQUIRED', '门店必须至少保留一名启用的管理员。', HttpStatus.CONFLICT);
        }
      }
      const after = await tx.staff.update({
        where: { id: staffId },
        data: {
          ...rest,
          ...(role ? { role } : {}),
          ...(status ? { status: status as StaffStatus } : {}),
          ...(passwordHash ? { passwordHash } : {}),
        },
        select: { id: true, username: true, displayName: true, role: true, status: true },
      });
      await tx.auditLog.create({ data: this.auditCreateData(actor, 'STAFF_UPDATE', 'staff', staffId, before, after) });
      return after;
    });
  }

  async listAuditLogs(staff: StaffPrincipal, query: PaginationDto): Promise<{ items: unknown[]; total: number }> {
    const where = { storeId: staff.storeId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total };
  }

  private assertStore(staff: StaffPrincipal, storeId: string): void {
    if (staff.storeId !== storeId) throw new ApiError('STORE_ACCESS_DENIED', '无权访问该门店。', HttpStatus.FORBIDDEN);
  }

  private async writeAudit(
    staff: StaffPrincipal,
    action: string,
    resource: string,
    resourceId: string,
    before: unknown,
    after: unknown,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: this.auditCreateData(staff, action, resource, resourceId, before, after),
    });
  }

  private auditCreateData(
    staff: StaffPrincipal,
    action: string,
    resource: string,
    resourceId: string,
    before: unknown,
    after: unknown,
  ): Prisma.AuditLogUncheckedCreateInput {
    return {
      storeId: staff.storeId,
      actorId: staff.id,
      actorRole: staff.role,
      action,
      resource,
      resourceId,
      beforeData: before === null ? Prisma.JsonNull : this.json(before),
      afterData: after === null ? Prisma.JsonNull : this.json(after),
      requestId: currentRequestId(),
    };
  }

  private json(value: unknown): Prisma.InputJsonValue {
    const sensitiveKeys = new Set([
      'contactName',
      'contactPhone',
      'addressSnapshot',
      'phone',
      'passwordHash',
      'wechatOpenId',
      'nickname',
      'rawNotification',
    ]);
    return JSON.parse(JSON.stringify(value, (key, nestedValue) =>
      sensitiveKeys.has(key) ? '[REDACTED]' : nestedValue)) as Prisma.InputJsonValue;
  }

  private parseDate(value: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new ApiError('INVALID_DATE', '日期格式必须为 YYYY-MM-DD。', HttpStatus.BAD_REQUEST);
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) throw new ApiError('INVALID_DATE', '日期无效。', HttpStatus.BAD_REQUEST);
    return date;
  }

  private exclusiveUpperDate(value: string): Date {
    const date = new Date(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) date.setUTCDate(date.getUTCDate() + 1);
    return date;
  }

  private actionTitle(action: AdminOrderAction, fulfillment: FulfillmentType): string {
    const titles: Record<AdminOrderAction, string> = {
      [AdminOrderAction.ACCEPT]: '门店已接单，正在制作',
      [AdminOrderAction.REJECT]: '门店已拒单',
      [AdminOrderAction.START_PREPARING]: '开始制作',
      [AdminOrderAction.MARK_READY]: fulfillment === FulfillmentType.PICKUP ? '餐品已备好，请到店自取' : '餐品已备好，等待配送',
      [AdminOrderAction.DISPATCH]: '配送员已出发',
      [AdminOrderAction.COMPLETE]: '订单已完成',
    };
    return titles[action];
  }
}
