import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StaffRole, type OrderDetail } from '@xiyi/contracts';
import { StaffAuthGuard } from '../auth/staff-auth.guard.js';
import { StaffRolesGuard } from '../auth/roles.guard.js';
import { StaffRoles } from '../auth/roles.decorator.js';
import type { StaffRequest } from '../auth/auth.types.js';
import { ApiError } from '../common/http-error.js';
import {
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
import { AdminService } from './admin.service.js';

@ApiTags('admin-auth')
@Controller('v1/admin/auth')
export class AdminAuthController {
  constructor(private readonly admin: AdminService) {}

  @Post('login')
  login(@Body() input: AdminLoginDto) {
    return this.admin.login(input);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(StaffAuthGuard, StaffRolesGuard)
@Controller('v1/admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('orders')
  listOrders(@Req() request: StaffRequest, @Query() query: AdminOrderQueryDto): Promise<{ items: OrderDetail[]; total: number }> {
    return this.admin.listOrders(request.staff, query);
  }

  @Get('orders/:orderId')
  getOrder(@Req() request: StaffRequest, @Param('orderId') orderId: string): Promise<OrderDetail & { contactPhone: string }> {
    return this.admin.getOrder(request.staff, orderId);
  }

  @Post('orders/:orderId/actions')
  @ApiOperation({ summary: '接单、备好、开始配送或完成订单' })
  act(
    @Req() request: StaffRequest,
    @Param('orderId') orderId: string,
    @Body() input: AdminActionDto,
  ): Promise<OrderDetail & { contactPhone: string }> {
    return this.admin.actOnOrder(request.staff, orderId, input);
  }

  @Post('orders/:orderId/refunds')
  @StaffRoles(StaffRole.ADMIN)
  refund(@Req() request: StaffRequest, @Param('orderId') orderId: string, @Body() input: AdminRefundDto) {
    return this.admin.refund(request.staff, orderId, input);
  }

  @Get('stores/:storeId/config')
  getStore(@Req() request: StaffRequest, @Param('storeId') storeId: string) {
    return this.admin.getStore(request.staff, storeId);
  }

  @Patch('stores/:storeId/config')
  @StaffRoles(StaffRole.ADMIN)
  updateStore(@Req() request: StaffRequest, @Param('storeId') storeId: string, @Body() input: UpdateStoreConfigDto) {
    return this.admin.updateStore(request.staff, storeId, input);
  }

  @Get('stores/:storeId/products')
  listProducts(@Req() request: StaffRequest, @Param('storeId') storeId: string) {
    return this.admin.listProducts(request.staff, storeId);
  }

  @Post('stores/:storeId/products')
  createProduct(@Req() request: StaffRequest, @Param('storeId') storeId: string, @Body() input: CreateProductDto) {
    return this.admin.createProduct(request.staff, storeId, input);
  }

  @Patch('stores/:storeId/products')
  updateProductCollection(@Req() request: StaffRequest, @Param('storeId') storeId: string, @Body() input: UpdateProductDto) {
    if (!input.id) throw new ApiError('PRODUCT_ID_REQUIRED', '更新商品必须提供 id。', HttpStatus.BAD_REQUEST);
    return this.admin.updateProduct(request.staff, storeId, input.id, input);
  }

  @Patch('stores/:storeId/products/:productId')
  updateProduct(
    @Req() request: StaffRequest,
    @Param('storeId') storeId: string,
    @Param('productId') productId: string,
    @Body() input: UpdateProductDto,
  ) {
    return this.admin.updateProduct(request.staff, storeId, productId, input);
  }

  @Get('stores/:storeId/inventories')
  listInventories(
    @Req() request: StaffRequest,
    @Param('storeId') storeId: string,
    @Query('date') inventoryDate?: string,
  ) {
    return this.admin.listInventories(request.staff, storeId, inventoryDate);
  }

  @Patch('stores/:storeId/inventories/:skuId')
  updateInventory(
    @Req() request: StaffRequest,
    @Param('storeId') storeId: string,
    @Param('skuId') skuId: string,
    @Body() input: UpdateInventoryDto,
  ) {
    return this.admin.updateInventory(request.staff, storeId, skuId, input);
  }

  @Get('stores/:storeId/delivery-zones')
  @StaffRoles(StaffRole.ADMIN)
  listZones(@Req() request: StaffRequest, @Param('storeId') storeId: string) {
    return this.admin.listZones(request.staff, storeId);
  }

  @Post('stores/:storeId/delivery-zones')
  @StaffRoles(StaffRole.ADMIN)
  createZone(@Req() request: StaffRequest, @Param('storeId') storeId: string, @Body() input: CreateDeliveryZoneDto) {
    return this.admin.createZone(request.staff, storeId, input);
  }

  @Patch('stores/:storeId/delivery-zones/:zoneId')
  @StaffRoles(StaffRole.ADMIN)
  updateZone(
    @Req() request: StaffRequest,
    @Param('storeId') storeId: string,
    @Param('zoneId') zoneId: string,
    @Body() input: UpdateDeliveryZoneDto,
  ) {
    return this.admin.updateZone(request.staff, storeId, zoneId, input);
  }

  @Get('staff')
  @StaffRoles(StaffRole.ADMIN)
  listStaff(@Req() request: StaffRequest, @Query() query: PaginationDto) {
    return this.admin.listStaff(request.staff, query);
  }

  @Post('staff')
  @StaffRoles(StaffRole.ADMIN)
  createStaff(@Req() request: StaffRequest, @Body() input: CreateStaffDto) {
    return this.admin.createStaff(request.staff, input);
  }

  @Patch('staff/:staffId')
  @StaffRoles(StaffRole.ADMIN)
  updateStaff(@Req() request: StaffRequest, @Param('staffId') staffId: string, @Body() input: UpdateStaffDto) {
    return this.admin.updateStaff(request.staff, staffId, input);
  }

  @Get('audit-logs')
  @StaffRoles(StaffRole.ADMIN)
  listAuditLogs(@Req() request: StaffRequest, @Query() query: PaginationDto) {
    return this.admin.listAuditLogs(request.staff, query);
  }
}
