import { describe, expect, it } from 'vitest';
import { businessDate } from './date.js';

describe('businessDate', () => {
  it('changes inventory day at Asia/Shanghai midnight rather than UTC midnight', () => {
    expect(businessDate(new Date('2026-07-14T15:59:59.999Z')).toISOString()).toBe('2026-07-14T00:00:00.000Z');
    expect(businessDate(new Date('2026-07-14T16:00:00.000Z')).toISOString()).toBe('2026-07-15T00:00:00.000Z');
  });

  it('supports an explicitly configured IANA business timezone', () => {
    expect(businessDate(new Date('2026-07-15T04:00:00.000Z'), 'America/New_York').toISOString())
      .toBe('2026-07-15T00:00:00.000Z');
  });
});
