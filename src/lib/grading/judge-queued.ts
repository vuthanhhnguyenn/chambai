import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Judge } from '@/lib/judge';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { gradeSubmission, type GradeResult } from './grade-submission';

/** The route has maxDuration = 60 s; stop starting new submissions after this budget. */
export const TIME_BUDGET_MS = 45_000;
/** A `judging` row older than this is considered abandoned. */
export const STALE_JUDGING_MS = 10 * 60 * 1000;
const MAX_CANDIDATES = 200;

export type JudgeQueuedDeps = {
  judge?: Judge;
  /** Defaults to process.env.CRON_SECRET. */
  secret?: string | undefined;
  now?: () => number;
  grade?: (id: string) => Promise<Pick<GradeResult, 'status'>>;
  /** Ids to grade, oldest first. */
  listCandidates?: (staleBeforeIso: string) => Promise<string[]>;
  countQueued?: () => Promise<number>;
};

function sha(s: string): Buffer {
  return createHash('sha256').update(s).digest();
}

/** Constant-time bearer check; an unset/empty secret never matches. */
export function isAuthorized(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret) return false;
  if (!authHeader) return false;
  return timingSafeEqual(sha(authHeader), sha(`Bearer ${secret}`));
}

async function defaultListCandidates(staleBeforeIso: string): Promise<string[]> {
  const { data, error } = await createAdminSupabase()
    .from('submissions')
    .select('id')
    .or(`status.in.(queued,system_error),and(status.eq.judging,created_at.lt.${staleBeforeIso})`)
    .order('created_at', { ascending: true })
    .limit(MAX_CANDIDATES);
  if (error) throw new Error(`list queued failed: ${error.message}`);
  return (data ?? []).map((r) => r.id as string);
}

async function defaultCountQueued(): Promise<number> {
  const { count, error } = await createAdminSupabase()
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'queued');
  if (error) throw new Error(`count queued failed: ${error.message}`);
  return count ?? 0;
}

export async function handleJudgeQueued(
  authHeader: string | null,
  deps: JudgeQueuedDeps = {},
): Promise<Response> {
  const secret = 'secret' in deps ? deps.secret : process.env.CRON_SECRET;
  if (!isAuthorized(authHeader, secret)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  const now = deps.now ?? Date.now;
  const grade = deps.grade ?? ((id: string) => gradeSubmission(id, { judge: deps.judge }));
  const listCandidates = deps.listCandidates ?? defaultListCandidates;
  const countQueued = deps.countQueued ?? defaultCountQueued;

  const start = now();
  const ids = await listCandidates(new Date(start - STALE_JUDGING_MS).toISOString());
  let graded = 0;
  for (const id of ids) {
    if (now() - start >= TIME_BUDGET_MS) break; // rest is picked up by the next run
    const res = await grade(id);
    if (res.status === 'queued') break; // out of quota
    graded++;
  }
  return Response.json({ graded, remainingQueued: await countQueued() });
}
