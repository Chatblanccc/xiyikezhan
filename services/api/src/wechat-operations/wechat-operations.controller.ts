import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { WechatOperationsService } from './wechat-operations.service.js';

export class WechatSubscriptionConfigDto {
  @ApiProperty({ description: 'Whether checkout should request the listed WeChat subscription templates.' })
  enabled!: boolean;

  @ApiProperty({
    type: [String],
    description: 'Public template IDs for wx.requestSubscribeMessage; empty when disabled or using the mock adapter.',
  })
  templateIds!: string[];
}

@ApiTags('wechat-operations')
@Controller('v1/wechat')
export class WechatOperationsController {
  constructor(private readonly operations: WechatOperationsService) {}

  @Get('subscription-config')
  @ApiOkResponse({ type: WechatSubscriptionConfigDto })
  subscriptionConfig(): WechatSubscriptionConfigDto {
    return this.operations.publicSubscriptionConfig();
  }
}
