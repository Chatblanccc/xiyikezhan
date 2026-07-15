import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { WechatLoginDto, WechatPhoneDto } from './auth.dto.js';
import { CustomerAuthGuard } from './customer-auth.guard.js';
import type { CustomerRequest } from './auth.types.js';

@ApiTags('auth')
@Controller('v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('wechat')
  @ApiOperation({ summary: '使用 wx.login code 静默登录' })
  login(@Body() input: WechatLoginDto): Promise<{ accessToken: string; expiresIn: number; customer: { id: string } }> {
    return this.auth.loginWithWechatCode(input.code);
  }

  @Post('wechat-phone')
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @ApiOperation({ summary: '按需使用 getPhoneNumber code 绑定手机号，仅返回脱敏值' })
  bindPhone(@Req() request: CustomerRequest, @Body() input: WechatPhoneDto): Promise<{ phoneMasked: string }> {
    return this.auth.bindWechatPhone(request.customer.id, input.code);
  }
}
