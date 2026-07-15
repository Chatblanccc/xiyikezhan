import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { requestContext } from './request-context.js';

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = typeof req.headers['x-request-id'] === 'string'
    ? req.headers['x-request-id'].slice(0, 80)
    : randomUUID();
  res.setHeader('x-request-id', requestId);
  requestContext.run({ requestId }, next);
}
