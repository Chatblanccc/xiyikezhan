import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import { ApiError } from '../common/http-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CustomerRequest } from './auth.types.js';

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CustomerRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new ApiError('CUSTOMER_AUTH_REQUIRED', '请先登录。', HttpStatus.UNAUTHORIZED);
    }
    try {
      const payload = jwt.verify(authorization.slice(7), this.config.getOrThrow<string>('CUSTOMER_JWT_SECRET'));
      if (typeof payload === 'string' || payload.type !== 'customer' || typeof payload.sub !== 'string'
        || typeof payload.openid !== 'string' || typeof payload.tokenVersion !== 'number') {
        throw new Error('Invalid customer token payload.');
      }
      const customer = await this.prisma.customer.findFirst({
        where: { id: payload.sub, deletedAt: null, tokenVersion: payload.tokenVersion },
      });
      if (!customer || customer.wechatOpenId !== payload.openid) throw new Error('Customer token revoked.');
      request.customer = { id: payload.sub, openid: payload.openid, tokenVersion: payload.tokenVersion };
      return true;
    } catch {
      throw new ApiError('INVALID_CUSTOMER_TOKEN', '登录状态已失效。', HttpStatus.UNAUTHORIZED);
    }
  }
}
