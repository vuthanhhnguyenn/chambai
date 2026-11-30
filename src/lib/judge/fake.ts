import type { Judge, RunRequest, RunResult } from './types';

/** Judge giả cho dev/test/e2e, hành vi chọn theo marker trong source. */
export class FakeJudge implements Judge {
  async run(req: RunRequest): Promise<RunResult> {
    const s = req.source;
    if (s.includes('COMPILE_ERROR'))
      return { status: 'compile_error', stdout: '', compileOutput: 'fake compile error' };
    if (s.includes('TLE')) return { status: 'time_limit', stdout: '', timeMs: req.timeLimitMs };
    if (s.includes('CRASH'))
      return { status: 'runtime_error', stdout: '', stderr: 'fake crash' };
    if (s.includes('PY_SYNTAX'))
      return {
        status: 'runtime_error',
        stdout: '',
        stderr: '  File "main.py", line 1\nSyntaxError: invalid syntax',
      };
    return { status: 'ok', stdout: req.stdin, timeMs: 1, memoryKb: 1024 };
  }
}
