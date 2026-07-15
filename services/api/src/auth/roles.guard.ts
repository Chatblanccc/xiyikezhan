import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { StaffRole } from '@xiyi/contracts';
import { ApiError } from '../common/http-error.js';
import type { StaffRequest } from './auth.types.js';
import { STAFF_ROLES_KEY } from './roles.decorator.js';

@Injectable()
export class StaffRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<StaffRole[]>(STAFF_ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const request = context.switchToHttp().getRequest<StaffRequest>();
    if (!roles.includes(request.staff.role as StaffRole)) {
      throw new ApiError('INSUFFICIENT_ROLE', '当前账号无权执行该操作。', HttpStatus.FORBIDDEN);
    }
    return true;
  }
}
