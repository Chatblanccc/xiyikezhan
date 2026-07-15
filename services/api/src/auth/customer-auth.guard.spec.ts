import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { CustomerAuthGuard } from './customer-auth.guard.js';

describe('CustomerAuthGuard token revocation', () => {
  it('rejects an old JWT after deletion increments tokenVersion or marks the customer deleted', async () => {
    const secret = 'customer-auth-test-secret-32-characters';
    const token = jwt.sign({ type: 'customer', openid: 'openid-1', tokenVersion: 0 }, secret, { subject: 'customer-1' });
    const request = { headers: { authorization: `Bearer ${token}` } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    };
    const config = { getOrThrow: vi.fn().mockReturnValue(secret) };
    const prisma = { customer: { findFirst: vi.fn().mockResolvedValue(null) } };
    const guard = new CustomerAuthGuard(config as never, prisma as never);
    await expect(guard.canActivate(context as never)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'INVALID_CUSTOMER_TOKEN' }),
    });
    expect(prisma.customer.findFirst).toHaveBeenCalledWith({
      where: { id: 'customer-1', deletedAt: null, tokenVersion: 0 },
    });
  });
});
