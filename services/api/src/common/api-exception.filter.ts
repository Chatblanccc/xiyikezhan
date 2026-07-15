import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { currentRequestId } from './request-context.js';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionBody = exception instanceof HttpException ? exception.getResponse() : null;
    const body = typeof exceptionBody === 'object' && exceptionBody !== null
      ? exceptionBody as Record<string, unknown>
      : {};
    const validationMessage = Array.isArray(body.message) ? body.message.join('; ') : body.message;
    const requestId = currentRequestId();
    if (!(exception instanceof HttpException)) {
      this.logger.error(JSON.stringify({
        event: 'unexpected_request_error',
        requestId,
        errorType: exception instanceof Error ? exception.name : 'UnknownError',
      }));
    }
    response.status(status).json({
      code: typeof body.code === 'string' ? body.code : status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED',
      message: status === HttpStatus.INTERNAL_SERVER_ERROR
        ? '服务暂时不可用，请稍后重试。'
        : typeof validationMessage === 'string' ? validationMessage : '请求未能完成。',
      requestId,
      ...(body.details && typeof body.details === 'object' ? { details: body.details } : {}),
    });
  }
}
