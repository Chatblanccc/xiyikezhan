import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import { ApiError } from '../common/http-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface CodeSessionResponse {
  openid?: string;
  unionid?: string;
  session_key?: string;
  errcode?: number;
  errmsg?: string;
}

interface AccessTokenResponse {
  access_token?: string;
  expires_in?: number;
  errcode?: number;
}

interface PhoneNumberResponse {
  errcode?: number;
  errmsg?: string;
  phone_info?: { phoneNumber?: string; purePhoneNumber?: string; countryCode?: string };
}

@Injectable()
export class AuthService {
  private accessTokenCache?: { value: string; expiresAt: number };
  constructor(private readonly config: ConfigService, private readonly prisma: PrismaService) {}

  async loginWithWechatCode(code: string): Promise<{ accessToken: string; expiresIn: number; customer: { id: string } }> {
    let openid: string;
    if (this.config.get<boolean>('ALLOW_DEV_AUTH') && code.startsWith('dev_')) {
      openid = `dev_${code.slice(4)}`.slice(0, 128);
    } else {
      const params = new URLSearchParams({
        appid: this.config.getOrThrow<string>('WECHAT_APP_ID'),
        secret: this.config.getOrThrow<string>('WECHAT_APP_SECRET'),
        js_code: code,
        grant_type: 'authorization_code',
      });
      const response = await fetch(`https://api.weixin.qq.com/sns/jscode2session?${params}`, {
        signal: AbortSignal.timeout(8_000),
      });
      const result = await response.json() as CodeSessionResponse;
      if (!response.ok || !result.openid || result.errcode) {
        throw new ApiError('WECHAT_LOGIN_FAILED', '微信登录失败。', HttpStatus.BAD_GATEWAY, {
          wechatCode: result.errcode,
        });
      }
      openid = result.openid;
    }
    const customer = await this.prisma.customer.upsert({
      where: { wechatOpenId: openid },
      create: { wechatOpenId: openid },
      update: {},
    });
    const expiresIn = 7 * 24 * 60 * 60;
    const accessToken = jwt.sign(
      { type: 'customer', openid, tokenVersion: customer.tokenVersion },
      this.config.getOrThrow<string>('CUSTOMER_JWT_SECRET'),
      { subject: customer.id, expiresIn },
    );
    return { accessToken, expiresIn, customer: { id: customer.id } };
  }

  async bindWechatPhone(customerId: string, code: string): Promise<{ phoneMasked: string }> {
    let phone: string;
    if (this.config.get<boolean>('ALLOW_DEV_AUTH') && /^dev_1\d{10}$/.test(code)) {
      phone = code.slice(4);
    } else {
      const accessToken = await this.getWechatAccessToken();
      const response = await fetch(
        `https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=${encodeURIComponent(accessToken)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ code }),
          signal: AbortSignal.timeout(8_000),
        },
      );
      const result = await response.json() as PhoneNumberResponse;
      phone = result.phone_info?.purePhoneNumber ?? result.phone_info?.phoneNumber ?? '';
      if (!response.ok || result.errcode || !/^1\d{10}$/.test(phone)) {
        throw new ApiError('WECHAT_PHONE_FAILED', '手机号授权失败，请重试或手工填写。', HttpStatus.BAD_GATEWAY, {
          wechatCode: result.errcode,
        });
      }
    }
    await this.prisma.customer.update({ where: { id: customerId }, data: { phone } });
    return { phoneMasked: `${phone.slice(0, 3)}****${phone.slice(-4)}` };
  }

  private async getWechatAccessToken(): Promise<string> {
    if (this.accessTokenCache && this.accessTokenCache.expiresAt > Date.now() + 60_000) {
      return this.accessTokenCache.value;
    }
    const params = new URLSearchParams({
      grant_type: 'client_credential',
      appid: this.config.getOrThrow<string>('WECHAT_APP_ID'),
      secret: this.config.getOrThrow<string>('WECHAT_APP_SECRET'),
    });
    const response = await fetch(`https://api.weixin.qq.com/cgi-bin/token?${params}`, {
      signal: AbortSignal.timeout(8_000),
    });
    const result = await response.json() as AccessTokenResponse;
    if (!response.ok || !result.access_token) {
      throw new ApiError('WECHAT_ACCESS_TOKEN_FAILED', '微信服务暂时不可用。', HttpStatus.BAD_GATEWAY, {
        wechatCode: result.errcode,
      });
    }
    this.accessTokenCache = {
      value: result.access_token,
      expiresAt: Date.now() + Math.max(300, result.expires_in ?? 7200) * 1000,
    };
    return result.access_token;
  }
}
