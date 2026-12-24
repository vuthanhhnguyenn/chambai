import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { getJudge, QuotaExceededError, type Judge, type Language } from '@/lib/judge';
import { markQuotaExhausted, refundQuota, reserveQuota } from '@/lib/judge/quota';
import { pickEncouragement } from '@/content/encouragements';
import { QUOTA_QUEUED_MESSAGE, SYSTEM_ERROR_MESSAGE } from '@/lib/submissions/messages';
import { submissionOutcome, type OutcomeKey } from './outcome';
import {
  COMPILE_OUTPUT_MAX,
  storedActualOutput,
  toTestView,
  truncate,
  type TestView,
} from './test-view';
import { canSeeTest, type TestVisibility } from './visibility';
import { isPythonSyntaxError, toVerdict, type Verdict } from './verdict';

export type { TestView } from './test-view';

export type GradeResult = {
  status: 'queued' | 'done' | 'compile_error' | 'system_error' | 'superseded';
  passed: number;
  total: number;
  tests: TestView[];
  compileOutput?: string;
  outcome?: OutcomeKey;
  message?: string;
};

type SubmissionRow = {
  id: string;
  student_id: string;
  problem_id: string;
  assignment_id: string | null;
  language: Language;
  source_code: string;
  status: string;
  passed_count: number;
  total_count: number;
  created_at: string;
  compile_output: string | null;
};

type TestRow = { id: string; ord: number; input: string; expected_output: string; is_sample: boolean };

const GRADABLE = ['queued', 'system_error', 'judging'];
/** A `judging` row older than this is considered abandoned (route maxDuration is 60 s). */
const JUDGING_STALE_SECONDS = 120;

async function setStatus(id: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await createAdminSupabase().from('submissions').update(patch).eq('id', id);
  if (error) throw new Error(`update submission failed: ${error.message}`);
}

async function clearResults(id: string): Promise<void> {
  const { error } = await createAdminSupabase().from('submission_results').delete().eq('submission_id', id);
  if (error) throw new Error(`clear results failed: ${error.message}`);
}

/** Results of an already-judged submission, as TestViews (sample tests carry input/expected/actual). */
async function loadTestViews(
  sub: SubmissionRow,
  db: SupabaseClient = createAdminSupabase(),
): Promise<TestView[]> {
  const { data, error } = await db
    .from('submission_results')
    .select('verdict, time_ms, actual_output, test_cases(ord, input, expected_output, is_sample, problems(test_visibility))')
    .eq('submission_id', sub.id);
  if (error) throw new Error(`load results failed: ${error.message}`);
  type Row = {
    verdict: Verdict;
    time_ms: number | null;
    actual_output: string | null;
    test_cases: {
      ord: number;
      input: string;
      expected_output: string;
      is_sample: boolean;
      problems: { test_visibility: TestVisibility } | null;
    } | null;
  };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.test_cases)
    .map((r) =>
      toTestView({
        ord: r.test_cases!.ord,
        isSample: r.test_cases!.is_sample,
        visible: canSeeTest(r.test_cases!.problems?.test_visibility ?? 'sample', r.test_cases!.is_sample),
        verdict: r.verdict,
        timeMs: r.time_ms,
        input: r.test_cases!.input,
        expected: r.test_cases!.expected_output,
        actual: r.actual_output,
      }),
    )
    .sort((a, b) => a.ord - b.ord);
}

async function stateOf(sub: SubmissionRow): Promise<GradeResult> {
  // 'judging' is reported as queued: the result is not available yet.
  const status = (sub.status === 'judging' ? 'queued' : sub.status) as GradeResult['status'];
  const done = status === 'done' || status === 'compile_error';
  return {
    status,
    passed: sub.passed_count,
    total: sub.total_count,
    tests: status === 'done' ? await loadTestViews(sub) : [],
    ...(done && sub.compile_output ? { compileOutput: sub.compile_output } : {}),
  };
}

async function currentState(id: string): Promise<GradeResult> {
  const { data, error } = await createAdminSupabase()
    .from('submissions')
    .select(
      'id, student_id, problem_id, assignment_id, language, source_code, status, passed_count, total_count, created_at, compile_output',
    )
    .eq('id', id)
    .single<SubmissionRow>();
  if (error) throw new Error(`load submission failed: ${error.message}`);
  return stateOf(data);
}

export async function gradeSubmission(
  id: string,
  deps: { judge?: Judge } = {},
): Promise<GradeResult> {
  const db = createAdminSupabase();
  const { data: sub, error: sErr } = await db
    .from('submissions')
    .select(
      'id, student_id, problem_id, assignment_id, language, source_code, status, passed_count, total_count, created_at, compile_output',
    )
    .eq('id', id)
    .maybeSingle<SubmissionRow>();
  if (sErr) throw new Error(`load submission failed: ${sErr.message}`);
  if (!sub) throw new Error(`submission ${id} not found`);

  if (!GRADABLE.includes(sub.status)) return stateOf(sub);

  const [{ data: tests, error: tErr }, { data: problem, error: pErr }] = await Promise.all([
    db
      .from('test_cases')
      .select('id, ord, input, expected_output, is_sample')
      .eq('problem_id', sub.problem_id)
      .order('ord'),
    db.from('problems').select('time_limit_ms, memory_limit_kb, test_visibility').eq('id', sub.problem_id).single(),
  ]);
  if (tErr || pErr || !problem) throw new Error(`load problem failed: ${(tErr ?? pErr)?.message}`);
  const cases = (tests ?? []) as TestRow[];
  const n = cases.length;
  if (n === 0) {
    await setStatus(id, { status: 'system_error', total_count: 0 });
    return { status: 'system_error', passed: 0, total: 0, tests: [], message: SYSTEM_ERROR_MESSAGE };
  }

  if (!(await reserveQuota(n))) {
    return { status: 'queued', passed: 0, total: n, tests: [], message: QUOTA_QUEUED_MESSAGE };
  }

  // Atomic claim (RPC): queued/system_error always, judging only when the earlier grader is stale.
  const { data: claimed, error: claimErr } = await db.rpc('claim_submission', {
    p_id: id,
    p_total: n,
    p_stale_seconds: JUDGING_STALE_SECONDS,
  });
  if (claimErr) {
    await refundQuota(n);
    throw new Error(`claim submission failed: ${claimErr.message}`);
  }
  if (claimed !== true) {
    // Lost the race (another grader is running, or it was superseded): give the quota back and
    // report the current state; nothing is graded here.
    await refundQuota(n);
    return currentState(id);
  }
  await clearResults(id);

  const judge = deps.judge ?? getJudge();
  const rows: {
    submission_id: string;
    test_case_id: string;
    verdict: Verdict;
    time_ms: number | null;
    memory_kb: number | null;
    actual_output: string | null;
  }[] = [];
  const views: TestView[] = [];
  let used = 0;

  for (const t of cases) {
    used++;
    let r;
    try {
      r = await judge.run({
        language: sub.language,
        source: sub.source_code,
        stdin: t.input,
        timeLimitMs: problem.time_limit_ms,
        memoryLimitKb: problem.memory_limit_kb,
      });
    } catch (e) {
      if (e instanceof QuotaExceededError) {
        // The call that hit 429 was not served: give back it and every call not yet made.
        await refundQuota(n - used + 1);
        await markQuotaExhausted();
        await clearResults(id);
        await setStatus(id, { status: 'queued', passed_count: 0 });
        return { status: 'queued', passed: 0, total: n, tests: [], message: QUOTA_QUEUED_MESSAGE };
      }
      // Network / unexpected failure: the cron will retry.
      await refundQuota(n - used + 1);
      await clearResults(id);
      await setStatus(id, { status: 'system_error', passed_count: 0 });
      return { status: 'system_error', passed: 0, total: n, tests: [], message: SYSTEM_ERROR_MESSAGE };
    }

    if (r.status === 'compile_error' || (used === 1 && isPythonSyntaxError(r))) {
      await refundQuota(n - used);
      await clearResults(id);
      const compileOutput = truncate(r.compileOutput || r.stderr || '', COMPILE_OUTPUT_MAX);
      await setStatus(id, {
        status: 'compile_error',
        passed_count: 0,
        compile_output: compileOutput,
        judged_at: new Date().toISOString(),
      });
      const attempt = await attemptNumber(sub);
      const outcome = submissionOutcome({ status: 'compile_error', verdicts: [], attemptNumber: attempt });
      return {
        status: 'compile_error',
        passed: 0,
        total: n,
        tests: [],
        compileOutput,
        outcome,
        message: await message(sub, outcome, 0, n, attempt),
      };
    }

    if (r.status === 'system_error') {
      await refundQuota(n - used);
      await clearResults(id);
      await setStatus(id, { status: 'system_error', passed_count: 0 });
      return { status: 'system_error', passed: 0, total: n, tests: [], message: SYSTEM_ERROR_MESSAGE };
    }

    const visible = canSeeTest(problem.test_visibility as TestVisibility, t.is_sample);
    // Test mẫu luôn lưu output để giáo viên xem; toTestView mới quyết định học sinh thấy gì.
    const actual = storedActualOutput(visible || t.is_sample, r.stdout);
    const verdict = toVerdict(r, t.expected_output) as Verdict;
    rows.push({
      submission_id: id,
      test_case_id: t.id,
      verdict,
      time_ms: r.timeMs ?? null,
      memory_kb: r.memoryKb ?? null,
      actual_output: actual,
    });
    views.push(
      toTestView({
        ord: t.ord,
        isSample: t.is_sample,
        visible,
        verdict,
        timeMs: r.timeMs,
        input: t.input,
        expected: t.expected_output,
        actual,
      }),
    );
  }

  const { error: insErr } = await db.from('submission_results').insert(rows);
  if (insErr) {
    await setStatus(id, { status: 'system_error', passed_count: 0 });
    throw new Error(`insert results failed: ${insErr.message}`);
  }
  const passed = rows.filter((r) => r.verdict === 'AC').length;
  await setStatus(id, { status: 'done', passed_count: passed, judged_at: new Date().toISOString() });

  const attempt = await attemptNumber(sub);
  const outcome = submissionOutcome({
    status: 'done',
    verdicts: rows.map((r) => r.verdict),
    attemptNumber: attempt,
  });
  return {
    status: 'done',
    passed,
    total: n,
    tests: views,
    outcome,
    message: await message(sub, outcome, passed, n, attempt),
  };
}

/** Judged submissions for the same (student, assignment, problem) up to and including this one. */
async function attemptNumber(sub: SubmissionRow): Promise<number> {
  let q = createAdminSupabase()
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', sub.student_id)
    .eq('problem_id', sub.problem_id)
    .in('status', ['done', 'compile_error']);
  q = sub.assignment_id === null ? q.is('assignment_id', null) : q.eq('assignment_id', sub.assignment_id);
  const { count, error } = await q;
  if (error) throw new Error(`count attempts failed: ${error.message}`);
  // This submission was just marked judged, so it is already part of the count.
  return Math.max(1, count ?? 1);
}

async function message(
  sub: SubmissionRow,
  outcome: OutcomeKey,
  passed: number,
  total: number,
  attempt: number,
  rand?: () => number,
): Promise<string> {
  let late = false;
  if (sub.assignment_id) {
    const { data } = await createAdminSupabase()
      .from('assignments')
      .select('due_at')
      .eq('id', sub.assignment_id)
      .maybeSingle();
    late = !!data?.due_at && new Date(sub.created_at).getTime() > new Date(data.due_at).getTime();
  }
  return pickEncouragement(outcome, { passed, total, attempt, late }, rand);
}

/**
 * Dựng lại GradeResult của một lần nộp từ DB (trang lịch sử). `client` phải đọc được test_cases và
 * submission_results (service role): trang gọi phải tự kiểm tra quyền xem lần nộp trước.
 * Câu khích lệ chọn bằng `() => 0` nên luôn là cùng một câu.
 */
export async function loadGradeResult(
  submissionId: string,
  client: SupabaseClient = createAdminSupabase(),
): Promise<GradeResult> {
  const { data: sub, error } = await client
    .from('submissions')
    .select(
      'id, student_id, problem_id, assignment_id, language, source_code, status, passed_count, total_count, created_at, compile_output',
    )
    .eq('id', submissionId)
    .maybeSingle<SubmissionRow>();
  if (error) throw new Error(`load submission failed: ${error.message}`);
  if (!sub) throw new Error(`submission ${submissionId} not found`);

  const base = { passed: sub.passed_count, total: sub.total_count };
  switch (sub.status) {
    case 'queued':
    case 'judging':
      return { status: 'queued', ...base, tests: [], message: QUOTA_QUEUED_MESSAGE };
    case 'system_error':
      return { status: 'system_error', ...base, tests: [], message: SYSTEM_ERROR_MESSAGE };
    case 'superseded':
      return { status: 'superseded', ...base, tests: [] };
  }

  // Số lần nộp đã chấm của bài này tính đến lần nộp đang xem.
  let q = client
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', sub.student_id)
    .eq('problem_id', sub.problem_id)
    .in('status', ['done', 'compile_error'])
    .lte('created_at', sub.created_at);
  q = sub.assignment_id === null ? q.is('assignment_id', null) : q.eq('assignment_id', sub.assignment_id);
  const { count, error: cErr } = await q;
  if (cErr) throw new Error(`count attempts failed: ${cErr.message}`);
  const attempt = Math.max(1, count ?? 1);

  if (sub.status === 'compile_error') {
    const outcome = submissionOutcome({ status: 'compile_error', verdicts: [], attemptNumber: attempt });
    return {
      status: 'compile_error',
      ...base,
      tests: [],
      ...(sub.compile_output ? { compileOutput: sub.compile_output } : {}),
      outcome,
      message: await message(sub, outcome, sub.passed_count, sub.total_count, attempt, () => 0),
    };
  }

  const tests = await loadTestViews(sub, client);
  if (tests.length === 0) return { status: 'done', ...base, tests };
  const outcome = submissionOutcome({
    status: 'done',
    verdicts: tests.map((t) => t.verdict),
    attemptNumber: attempt,
  });
  return {
    status: 'done',
    ...base,
    tests,
    outcome,
    message: await message(sub, outcome, sub.passed_count, sub.total_count, attempt, () => 0),
  };
}
