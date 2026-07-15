import { Body, Controller, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { OrderDetail } from '@xiyi/contracts';
import { CustomerAuthGuard } from '../auth/customer-auth.guard.js';
import type { CustomerRequest } from '../auth/auth.types.js';
import { CreateOrderDto, CustomerOrderQueryDto } from './order.dto.js';
import { OrdersService } from './orders.service.js';

@ApiTags('orders')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('v1/orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: '按报价快照创建订单并原子预留库存' })
  create(
    @Req() request: CustomerRequest,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() input: CreateOrderDto,
  ): Promise<OrderDetail> {
    return this.orders.create(request.customer.id, idempotencyKey, input);
  }

  @Get()
  list(
    @Req() request: CustomerRequest,
    @Query() query: CustomerOrderQueryDto,
  ): Promise<{ items: OrderDetail[]; total: number; page: number; pageSize: number }> {
    return this.orders.list(request.customer.id, query.page, query.pageSize);
  }

  @Get(':orderId')
  get(@Req() request: CustomerRequest, @Param('orderId') orderId: string): Promise<OrderDetail> {
    return this.orders.getDetail(orderId, request.customer.id);
  }

  @Post(':orderId/cancel')
  cancel(@Req() request: CustomerRequest, @Param('orderId') orderId: string): Promise<OrderDetail> {
    return this.orders.cancel(orderId, request.customer.id);
  }
}
