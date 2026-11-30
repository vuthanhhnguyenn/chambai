import type { RunResult } from '@/lib/judge/types';
import { outputsMatch } from './compare';

export type Verdict = 'AC' | 'WA' | 'TLE' | 'RE';

export class JudgeSystemError extends Error {
  constructor(message = 'Judge system error') {
    super(message);
    this.name = 'JudgeSystemError';
  }
}

export function isPythonSyntaxError(r: RunResult): boolean {
  return r.status === 'runtime_error' && /\b(SyntaxError|IndentationError|TabError)\b/.test(r.stderr ?? '');
}

export function toVerdict(r: RunResult, expected: string): Verdict | 'CE' {
  switch (r.status) {
    case 'compile_error':
      return 'CE';
    case 'ok':
      return outputsMatch(expected, r.stdout) ? 'AC' : 'WA';
    case 'time_limit':
      return 'TLE';
    case 'runtime_error':
      return 'RE';
    case 'system_error':
      throw new JudgeSystemError(r.stderr);
  }
}
