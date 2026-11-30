import { describe, expect, it } from 'vitest';
import { FakeJudge } from './fake';
import type { RunRequest } from './types';

const base: RunRequest = {
  language: 'cpp', source: 'ok', stdin: '5 6', timeLimitMs: 1000, memoryLimitKb: 1000,
};
const run = (source: string, stdin = '5 6') => new FakeJudge().run({ ...base, source, stdin });

describe('FakeJudge', () => {
  it('echoes stdin as stdout by default', async () => {
    expect(await run('nothing special', 'abc')).toMatchObject({ status: 'ok', stdout: 'abc' });
  });
  it('COMPILE_ERROR', async () => {
    expect(await run('// COMPILE_ERROR')).toMatchObject({
      status: 'compile_error', compileOutput: 'fake compile error',
    });
  });
  it('TLE', async () => {
    expect((await run('// TLE')).status).toBe('time_limit');
  });
  it('CRASH', async () => {
    expect(await run('// CRASH')).toMatchObject({ status: 'runtime_error', stderr: 'fake crash' });
  });
  it('PY_SYNTAX', async () => {
    expect(await run('PY_SYNTAX')).toMatchObject({
      status: 'runtime_error',
      stderr: '  File "main.py", line 1\nSyntaxError: invalid syntax',
    });
  });
});
