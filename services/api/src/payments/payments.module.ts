import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MockPaymentGateway } from './mock-payment.gateway.js';
import { PAYMENT_GATEWAY } from './payment.gateway.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { WechatPaymentGateway } from './wechat-payment.gateway.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [PaymentsController],
  providers: [
    MockPaymentGateway,
    WechatPaymentGateway,
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService, MockPaymentGateway, WechatPaymentGateway],
      useFactory: (
        config: ConfigService,
        mock: MockPaymentGateway,
        wechat: WechatPaymentGateway,
      ) => config.get<'mock' | 'wechat'>('PAYMENT_PROVIDER') === 'wechat' ? wechat : mock,
    },
    PaymentsService,
  ],
  exports: [PaymentsService, PAYMENT_GATEWAY],
})
export class PaymentsModule {}
