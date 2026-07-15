import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContextValue {
  requestId: string;
}

export const requestContext = new AsyncLocalStorage<RequestContextValue>();

export const currentRequestId = (): string => requestContext.getStore()?.requestId ?? 'unknown';
