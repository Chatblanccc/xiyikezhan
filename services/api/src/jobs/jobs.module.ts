import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module.js';
import { WechatOperationsModule } from '../wechat-operations/wechat-operations.module.js';
import { InternalJobGuard } from './internal-job.guard.js';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';

@Module({
  imports: [PaymentsModule, WechatOperationsModule],
  controllers: [JobsController],
  providers: [JobsService, InternalJobGuard],
})
export class JobsModule {}
