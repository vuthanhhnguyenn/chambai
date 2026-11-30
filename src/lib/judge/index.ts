import 'server-only';
import { FakeJudge } from './fake';
import { Judge0RapidApiJudge } from './judge0';
import type { Judge } from './types';

export { QuotaExceededError } from './errors';
export type { Judge, Language, RunRequest, RunResult } from './types';

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

function langId(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function getJudge(): Judge {
  const provider = process.env.JUDGE_PROVIDER || 'judge0';
  if (provider === 'fake') return new FakeJudge();
  if (provider !== 'judge0') {
    throw new Error(`Unknown JUDGE_PROVIDER "${provider}" (expected judge0 | fake)`);
  }
  return new Judge0RapidApiJudge({
    baseUrl: required('JUDGE0_BASE_URL'),
    apiKey: required('JUDGE0_API_KEY'),
    apiHost: required('JUDGE0_API_HOST'),
    langIds: {
      cpp: langId('JUDGE0_LANG_CPP', 54),
      python: langId('JUDGE0_LANG_PYTHON', 71),
    },
  });
}
