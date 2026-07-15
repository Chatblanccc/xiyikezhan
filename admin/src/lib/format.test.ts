import { asMoneyCents } from '@xiyi/contracts';
import { describe, expect, it } from 'vitest';
import { formatMoney, maskPhone } from './format';

describe('admin formatting', () => {
  it('formats integer cents without losing precision', () => {
    expect(formatMoney(asMoneyCents(1280))).toContain('12.80');
  });

  it('masks mainland phone numbers', () => {
    expect(maskPhone('13812345678')).toBe('138****5678');
  });
});
