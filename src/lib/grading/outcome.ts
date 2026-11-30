import type { Verdict } from './verdict';

export type OutcomeKey =
  | 'all_passed'
  | 'partial'
  | 'none_passed'
  | 'compile_error'
  | 'time_limit'
  | 'many_attempts';

export function submissionOutcome(i: {
  status: 'done' | 'compile_error';
  verdicts: Verdict[];
  attemptNumber: number;
}): OutcomeKey {
  if (i.status === 'compile_error') return 'compile_error';
  if (i.verdicts.length === 0) {
    throw new Error('submissionOutcome: no verdicts for a done submission');
  }
  if (i.verdicts.every((v) => v === 'AC')) return 'all_passed';
  if (i.verdicts.includes('TLE') && !i.verdicts.includes('WA')) return 'time_limit';
  if (i.attemptNumber >= 3) return 'many_attempts';
  if (i.verdicts.includes('AC')) return 'partial';
  return 'none_passed';
}
