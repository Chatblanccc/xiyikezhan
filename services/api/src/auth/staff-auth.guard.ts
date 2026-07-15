import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import { ApiError } from '../common/http-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { StaffRequest } from './auth.types.js';

@Injectable()
export class StaffAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new ApiError('STAFF_AUTH_REQUIRED', '请先登录运营后台。', HttpStatus.UNAUTHORIZED);
    }
    try {
      const payload = jwt.verify(authorization.slice(7), this.config.getOrThrow<string>('ADMIN_JWT_SECRET'));
      if (typeof payload === 'string' || payload.type !== 'staff' || typeof payload.sub !== 'string'
        || typeof payload.storeId !== 'string' || (payload.role !== 'ADMIN' && payload.role !== 'STORE_OPERATOR')) {
        throw new Error('Invalid staff token payload.');
      }
      const staff = await this.prisma.staff.findFirst({ where: { id: payload.sub, status: 'ACTIVE' } });
      if (!staff || staff.storeId !== payload.storeId || staff.role !== payload.role) throw new Error('Staff disabled.');
      request.staff = { id: payload.sub, storeId: payload.storeId, role: payload.role };
      return true;
    } catch {
      throw new ApiError('INVALID_STAFF_TOKEN', '后台登录状态已失效。', HttpStatus.UNAUTHORIZED);
    }
  }
}
