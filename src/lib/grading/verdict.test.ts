import { describe, expect, it } from 'vitest';
import { isPythonSyntaxError, JudgeSystemError, toVerdict } from './verdict';

describe('toVerdict', () => {
  it('AC when output matches', () => {
    expect(toVerdict({ status: 'ok', stdout: '5\n' }, '5')).toBe('AC');
  });
  it('WA when output differs', () => {
    expect(toVerdict({ status: 'ok', stdout: '6' }, '5')).toBe('WA');
  });
  it('CE on compile error', () => {
    expect(toVerdict({ status: 'compile_error', stdout: '' }, '5')).toBe('CE');
  });
  it('TLE and RE', () => {
    expect(toVerdict({ status: 'time_limit', stdout: '' }, '5')).toBe('TLE');
    expect(toVerdict({ status: 'runtime_error', stdout: '' }, '5')).toBe('RE');
  });
  it('throws JudgeSystemError on system error', () => {
    expect(() => toVerdict({ status: 'system_error', stdout: '' }, '5')).toThrow(JudgeSystemError);
  });
});

describe('isPythonSyntaxError', () => {
  it('detects SyntaxError', () => {
    expect(
      isPythonSyntaxError({
        status: 'runtime_error',
        stdout: '',
        stderr: '  File "x", line 1\nSyntaxError: invalid syntax',
      }),
    ).toBe(true);
  });
  it('rejects other runtime errors', () => {
    expect(
      isPythonSyntaxError({ status: 'runtime_error', stdout: '', stderr: 'ZeroDivisionError' }),
    ).toBe(false);
  });
});
