import { describe, expect, it } from 'vitest';
import { submissionOutcome } from './outcome';

describe('submissionOutcome', () => {
  it('all_passed', () => {
    expect(submissionOutcome({ status: 'done', verdicts: ['AC', 'AC'], attemptNumber: 5 })).toBe('all_passed');
  });
  it('partial', () => {
    expect(submissionOutcome({ status: 'done', verdicts: ['AC', 'WA'], attemptNumber: 1 })).toBe('partial');
  });
  it('many_attempts from attempt 3', () => {
    expect(submissionOutcome({ status: 'done', verdicts: ['AC', 'WA'], attemptNumber: 3 })).toBe('many_attempts');
  });
  it('time_limit when TLE and no WA', () => {
    expect(submissionOutcome({ status: 'done', verdicts: ['AC', 'TLE'], attemptNumber: 1 })).toBe('time_limit');
  });
  it('none_passed when WA and TLE mix with no AC', () => {
    expect(submissionOutcome({ status: 'done', verdicts: ['WA', 'TLE'], attemptNumber: 1 })).toBe('none_passed');
  });
  it('compile_error', () => {
    expect(submissionOutcome({ status: 'compile_error', verdicts: [], attemptNumber: 4 })).toBe('compile_error');
  });
  it('throws when done with no verdicts', () => {
    expect(() => submissionOutcome({ status: 'done', verdicts: [], attemptNumber: 1 })).toThrow();
  });
});
