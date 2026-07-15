import type { NextFunction, Request, Response } from 'express';
import { currentRequestId } from './request-context.js';

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();
const WINDOW_MS = 60_000;

const routeLimit = (request: Request): { name: string; limit: number } => {
  const path = request.path;
  if (path === '/v1/auth/wechat' || path === '/v1/admin/auth/login') return { name: 'login', limit: 10 };
  if (path === '/v1/auth/wechat-phone') return { name: 'phone', limit: 10 };
  if (request.method === 'POST' && /\/v1\/admin\/orders\/[^/]+\/refunds$/.test(path)) return { name: 'refund', limit: 10 };
  if (path.includes('/wechat-pay/')) return { name: 'wechat-callback', limit: 600 };
  if (path.startsWith('/v1/internal/jobs/')) return { name: 'internal-job', limit: 60 };
  return { name: 'global', limit: 300 };
};

export function securityHeadersMiddleware(_request: Request, response: Response, next: NextFunction): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  if (process.env.NODE_ENV === 'production') {
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

export function rateLimitMiddleware(request: Request, response: Response, next: NextFunction): void {
  const now = Date.now();
  const policy = routeLimit(request);
  const key = `${request.ip ?? request.socket.remoteAddress ?? 'unknown'}:${policy.name}`;
  const current = buckets.get(key);
  const bucket = !current || current.resetAt <= now ? { count: 0, resetAt: now + WINDOW_MS } : current;
  bucket.count += 1;
  buckets.set(key, bucket);
  response.setHeader('RateLimit-Limit', policy.limit.toString());
  response.setHeader('RateLimit-Remaining', Math.max(0, policy.limit - bucket.count).toString());
  response.setHeader('RateLimit-Reset', Math.ceil(bucket.resetAt / 1000).toString());
  if (bucket.count > policy.limit) {
    response.setHeader('Retry-After', Math.ceil((bucket.resetAt - now) / 1000).toString());
    response.status(429).json({ code: 'RATE_LIMITED', message: '请求过于频繁，请稍后重试。', requestId: currentRequestId() });
    return;
  }
  if (buckets.size > 10_000) {
    for (const [bucketKey, value] of buckets) if (value.resetAt <= now) buckets.delete(bucketKey);
  }
  next();
}
