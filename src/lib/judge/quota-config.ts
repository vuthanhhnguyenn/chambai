export interface QuotaConfig {
  limit: number;
  runReserve: number;
}

function int(v: string | undefined, fallback: number, min: number): number {
  if (v === undefined || v.trim() === '') return fallback;
  const n = Number(v);
  return Number.isInteger(n) && n >= min ? n : fallback;
}

export function readQuotaConfig(
  env: Record<string, string | undefined> = process.env,
): QuotaConfig {
  return {
    limit: int(env.JUDGE_DAILY_LIMIT, 50, 1),
    runReserve: int(env.RUN_RESERVE, 10, 0),
  };
}
