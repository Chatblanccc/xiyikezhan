import { timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { ApiError } from '../common/http-error.js';

@Injectable()
export class InternalJobGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const actual = request.headers['x-internal-job-token'];
    const expected = this.config.getOrThrow<string>('INTERNAL_JOB_TOKEN');
    const actualBuffer = Buffer.from(typeof actual === 'string' ? actual : '');
    const expectedBuffer = Buffer.from(expected);
    if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
      throw new ApiError('INVALID_JOB_TOKEN', '定时任务鉴权失败。', HttpStatus.UNAUTHORIZED);
    }
    return true;
  }
}
