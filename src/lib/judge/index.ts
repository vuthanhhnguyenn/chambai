import 'server-only';
import { FakeJudge } from './fake';
import { readJudge0Config } from './judge-config';
import { Judge0RapidApiJudge } from './judge0';
import type { Judge } from './types';

export { QuotaExceededError } from './errors';
export type { Judge, Language, RunRequest, RunResult } from './types';

export function getJudge(): Judge {
  const provider = process.env.JUDGE_PROVIDER || 'judge0';
  if (provider === 'fake') return new FakeJudge();
  if (provider !== 'judge0') {
    throw new Error(`Unknown JUDGE_PROVIDER "${provider}" (expected judge0 | fake)`);
  }
  return new Judge0RapidApiJudge(readJudge0Config());
}
