import 'server-only';
import { z } from 'zod';
import type { Profile } from '@/lib/auth';
import { gradeSubmission } from '@/lib/grading/grade-submission';
import { getJudge, QuotaExceededError, type Judge, type RunResult } from '@/lib/judge';
import { markQuotaExhausted, refundQuota, reserveQuota } from '@/lib/judge/quota';
import { createAdminSupabase } from '@/lib/supabase/admin';
import {
  checkSource,
  MAX_SOURCE_BYTES,
  RUN_QUOTA_MESSAGE,
  SUBMIT_ERROR_MESSAGES,
  type SubmitError,
} from './messages';
import { createSubmission } from './submit';

const language = z.enum(['cpp', 'python']);
const submitBody = z.object({
  problemId: z.uuid(),
  assignmentId: z.uuid().nullable().optional(),
  language,
  source: z.string(),
});
const runBody = z.object({
  problemId: z.uuid(),
  language,
  source: z.string(),
  stdin: z.string().default(''),
});

function submitError(error: SubmitError): Response {
  return Response.json({ error, message: SUBMIT_ERROR_MESSAGES[error] }, { status: 400 });
}
const badRequest = () => Response.json({ error: 'bad_request', message: 'Yêu cầu không hợp lệ.' }, { status: 400 });

/** Students must name an assignment; teachers submit test runs with assignmentId = null. */
export async function handleSubmit(
  profile: Profile,
  body: unknown,
  deps: { judge?: Judge } = {},
): Promise<Response> {
  const parsed = submitBody.safeParse(body);
  if (!parsed.success) return badRequest();
  const b = parsed.data;
  const assignmentId = profile.role === 'teacher' ? null : (b.assignmentId ?? null);
  if (profile.role === 'student' && assignmentId === null) return submitError('not_assigned');

  const created = await createSubmission({
    studentId: profile.id,
    problemId: b.problemId,
    assignmentId,
    language: b.language,
    source: b.source,
  });
  if ('error' in created) return submitError(created.error);
  return Response.json(await gradeSubmission(created.id, deps));
}

export async function handleRun(
  _profile: Profile,
  body: unknown,
  deps: { judge?: Judge } = {},
): Promise<Response> {
  const parsed = runBody.safeParse(body);
  if (!parsed.success) return badRequest();
  const b = parsed.data;

  const bad = checkSource(b.source);
  if (bad) return submitError(bad);
  if (new TextEncoder().encode(b.stdin).length > MAX_SOURCE_BYTES) return submitError('too_large');

  const { data: problem, error } = await createAdminSupabase()
    .from('problems')
    .select('languages, time_limit_ms, memory_limit_kb')
    .eq('id', b.problemId)
    .maybeSingle();
  if (error) throw new Error(`load problem failed: ${error.message}`);
  if (!problem || !(problem.languages as string[]).includes(b.language)) {
    return submitError('language_not_allowed');
  }

  const runQuota = () =>
    Response.json({ error: 'run_quota', message: RUN_QUOTA_MESSAGE }, { status: 429 });
  if (!(await reserveQuota(1, { keepReserve: true }))) return runQuota();

  let result: RunResult;
  try {
    result = await (deps.judge ?? getJudge()).run({
      language: b.language,
      source: b.source,
      stdin: b.stdin,
      timeLimitMs: problem.time_limit_ms,
      memoryLimitKb: problem.memory_limit_kb,
    });
  } catch (e) {
    if (e instanceof QuotaExceededError) {
      await refundQuota(1);
      await markQuotaExhausted();
      return runQuota();
    }
    await refundQuota(1);
    throw e;
  }
  if (result.status === 'system_error') await refundQuota(1);
  return Response.json({ result });
}
