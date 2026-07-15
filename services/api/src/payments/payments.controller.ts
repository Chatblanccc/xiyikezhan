import { Controller, HttpCode, Param, Post, RawBodyRequest, Req, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { WechatPrepayResponse } from '@xiyi/contracts';
import { Inject } from '@nestjs/common';
import { CustomerAuthGuard } from '../auth/customer-auth.guard.js';
import type { CustomerRequest } from '../auth/auth.types.js';
import { PAYMENT_GATEWAY, type PaymentGateway } from './payment.gateway.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('payments')
@Controller('v1')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  @Post('orders/:orderId/wechat-prepay')
  @UseGuards(CustomerAuthGuard)
  @ApiOperation({ summary: '创建微信预支付单；mock 仅可用于非生产环境' })
  createPrepay(
    @Req() request: CustomerRequest,
    @Param('orderId') orderId: string,
  ): Promise<WechatPrepayResponse> {
    return this.payments.createPrepay(orderId, request.customer.id, request.customer.openid);
  }

  @Post('wechat-pay/notify')
  @HttpCode(200)
  async notify(@Req() req: RawBodyRequest<Request>): Promise<{ code: 'SUCCESS'; message: string }> {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body));
    const notification = await this.gateway.parseNotification(rawBody, req.headers);
    await this.payments.handleNotification(notification);
    return { code: 'SUCCESS', message: '成功' };
  }

  @Post('wechat-pay/refund-notify')
  @HttpCode(200)
  async refundNotify(@Req() req: RawBodyRequest<Request>): Promise<{ code: 'SUCCESS'; message: string }> {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body));
    const notification = await this.gateway.parseRefundNotification(rawBody, req.headers);
    await this.payments.handleRefundNotification(notification);
    return { code: 'SUCCESS', message: '成功' };
  }
}
