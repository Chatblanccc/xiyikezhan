import { Module } from '@nestjs/common';
import { WechatOperationsService } from './wechat-operations.service.js';
import { WechatPlatformClient } from './wechat-platform.client.js';
import { WechatOperationsController } from './wechat-operations.controller.js';

@Module({
  controllers: [WechatOperationsController],
  providers: [WechatOperationsService, WechatPlatformClient],
  exports: [WechatOperationsService],
})
export class WechatOperationsModule {}
