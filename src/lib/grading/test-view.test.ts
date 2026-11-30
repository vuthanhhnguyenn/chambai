import { describe, expect, it } from 'vitest';
import {
  ACTUAL_OUTPUT_MAX,
  COMPILE_OUTPUT_MAX,
  storedActualOutput,
  toTestView,
  truncate,
} from './test-view';

describe('truncate', () => {
  it('keeps short strings and cuts long ones', () => {
    expect(truncate('abc', 5)).toBe('abc');
    expect(truncate('x'.repeat(5000), ACTUAL_OUTPUT_MAX)).toHaveLength(2048);
    expect(COMPILE_OUTPUT_MAX).toBe(4000);
  });
});

describe('storedActualOutput', () => {
  it('stores only for samples, truncated to 2048', () => {
    expect(storedActualOutput(true, 'y'.repeat(5000))).toHaveLength(2048);
    expect(storedActualOutput(false, 'secret')).toBeNull();
  });
});

describe('toTestView', () => {
  const base = { ord: 2, verdict: 'WA' as const, timeMs: 5 };
  it('exposes input/expected/actual for samples', () => {
    expect(
      toTestView({ ...base, isSample: true, input: 'i', expected: 'e', actual: 'a' }),
    ).toEqual({ ord: 2, isSample: true, verdict: 'WA', timeMs: 5, input: 'i', expected: 'e', actual: 'a' });
  });
  it('hides them for hidden tests', () => {
    const v = toTestView({ ...base, isSample: false, input: 'i', expected: 'e', actual: 'a' });
    expect(v).toEqual({ ord: 2, isSample: false, verdict: 'WA', timeMs: 5 });
    expect('input' in v).toBe(false);
  });
  it('omits timeMs when unknown', () => {
    expect('timeMs' in toTestView({ ord: 1, isSample: false, verdict: 'AC', timeMs: null })).toBe(false);
  });
});
