import type { Judge0Config } from './judge0';

type Env = Record<string, string | undefined>;

function str(env: Env, name: string, fallback: string): string {
  const v = env[name];
  return v && v.trim() !== '' ? v : fallback;
}

function langId(env: Env, name: string, fallback: number): number {
  const n = Number(env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function readJudge0Config(env: Env = process.env): Judge0Config {
  const apiKey = env.JUDGE0_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    throw new Error('Missing environment variable JUDGE0_API_KEY');
  }
  return {
    baseUrl: str(env, 'JUDGE0_BASE_URL', 'https://judge0-ce.p.rapidapi.com'),
    apiKey,
    apiHost: str(env, 'JUDGE0_API_HOST', 'judge0-ce.p.rapidapi.com'),
    langIds: {
      cpp: langId(env, 'JUDGE0_LANG_CPP', 54),
      python: langId(env, 'JUDGE0_LANG_PYTHON', 71),
    },
  };
}
