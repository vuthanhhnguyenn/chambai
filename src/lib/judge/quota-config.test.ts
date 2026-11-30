import { describe, expect, it } from 'vitest';
import { readQuotaConfig } from './quota-config';

describe('readQuotaConfig', () => {
  it('defaults to 50/10', () => {
    expect(readQuotaConfig({})).toEqual({ limit: 50, runReserve: 10 });
  });
  it('reads overrides', () => {
    expect(readQuotaConfig({ JUDGE_DAILY_LIMIT: '100', RUN_RESERVE: '5' })).toEqual({
      limit: 100, runReserve: 5,
    });
  });
  it('allows RUN_RESERVE=0', () => {
    expect(readQuotaConfig({ RUN_RESERVE: '0' }).runReserve).toBe(0);
  });
  it('falls back to defaults on garbage', () => {
    expect(readQuotaConfig({ JUDGE_DAILY_LIMIT: 'abc', RUN_RESERVE: '-3' })).toEqual({
      limit: 50, runReserve: 10,
    });
    expect(readQuotaConfig({ JUDGE_DAILY_LIMIT: '0', RUN_RESERVE: '' })).toEqual({
      limit: 50, runReserve: 10,
    });
  });
});
