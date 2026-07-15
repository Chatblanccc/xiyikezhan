import type { Request } from 'express';

export interface CustomerPrincipal {
  id: string;
  openid: string;
  tokenVersion: number;
}

export interface CustomerRequest extends Request {
  customer: CustomerPrincipal;
}

export interface StaffPrincipal {
  id: string;
  storeId: string;
  role: 'ADMIN' | 'STORE_OPERATOR';
}

export interface StaffRequest extends Request {
  staff: StaffPrincipal;
}
