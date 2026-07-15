import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiParam, ApiTags } from '@nestjs/swagger';
import { InternalJobGuard } from './internal-job.guard.js';
import { JobsService } from './jobs.service.js';

@ApiTags('internal-jobs')
@ApiHeader({ name: 'x-internal-job-token', required: true })
@UseGuards(InternalJobGuard)
@Controller('v1/internal/jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Post('close-expired-orders')
  closeExpiredOrders() {
    return this.jobs.closeExpiredOrders();
  }

  @Post('expire-unaccepted-orders')
  expireUnacceptedOrders() {
    return this.jobs.expireUnacceptedOrders();
  }

  @Post('reconcile-payments')
  reconcilePayments() {
    return this.jobs.reconcilePayments();
  }

  @Post('process-wechat-operations')
  processWechatOperations() {
    return this.jobs.processWechatOperations();
  }

  @Post('wechat-operations/:operationId/requeue')
  @ApiParam({ name: 'operationId' })
  requeueWechatOperation(@Param('operationId') operationId: string) {
    return this.jobs.requeueWechatOperation(operationId);
  }
}
