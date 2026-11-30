import 'server-only';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { readQuotaConfig } from './quota-config';

/** Giữ chỗ n lượt; true nếu còn đủ. keepReserve: chừa RUN_RESERVE lượt cho chạy thử. */
export async function reserveQuota(
  n: number,
  opts?: { keepReserve?: boolean },
): Promise<boolean> {
  const { limit, runReserve } = readQuotaConfig();
  const { data, error } = await createAdminSupabase().rpc('try_reserve_quota', {
    p_n: n,
    p_limit: limit - (opts?.keepReserve ? runReserve : 0),
  });
  if (error) throw new Error(`try_reserve_quota failed: ${error.message}`);
  return data === true;
}

export async function refundQuota(n: number): Promise<void> {
  if (n <= 0) return;
  const { error } = await createAdminSupabase().rpc('refund_quota', { p_n: n });
  if (error) throw new Error(`refund_quota failed: ${error.message}`);
}

export async function markQuotaExhausted(): Promise<void> {
  const { limit } = readQuotaConfig();
  const { error } = await createAdminSupabase().rpc('set_quota_exhausted', { p_limit: limit });
  if (error) throw new Error(`set_quota_exhausted failed: ${error.message}`);
}

export async function getQuotaStatus(): Promise<{
  used: number;
  limit: number;
  remaining: number;
}> {
  const { limit } = readQuotaConfig();
  const { data, error } = await createAdminSupabase().rpc('quota_used_today');
  if (error) throw new Error(`quota_used_today failed: ${error.message}`);
  const used = Number(data ?? 0);
  return { used, limit, remaining: Math.max(0, limit - used) };
}
