import 'server-only';
import { z } from 'zod';
import { TEST_VISIBILITIES } from '@/lib/grading/visibility';
import { createAdminSupabase } from '@/lib/supabase/admin';

const MAX_TEXT = 100_000;

export const problemInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  statementMd: z.string().max(MAX_TEXT),
  languages: z.array(z.enum(['cpp', 'python'])).min(1),
  timeLimitMs: z.number().int().min(100).max(5000),
  memoryLimitKb: z.number().int().min(1024).max(1_048_576),
  testVisibility: z.enum(TEST_VISIBILITIES),
  tests: z
    .array(
      z.object({
        input: z.string().max(MAX_TEXT),
        expectedOutput: z.string().max(MAX_TEXT),
        isSample: z.boolean(),
      }),
    )
    .max(20),
});

export type ProblemInput = z.infer<typeof problemInputSchema>;

type ExistingTest = { id: string; ord: number; input: string; expected_output: string };

/** Gọi sau khi đã kiểm tra quyền giáo viên (requireTeacher) ở server action. */
export async function saveProblem(id: string | null, raw: ProblemInput): Promise<{ id: string }> {
  const input = problemInputSchema.parse(raw);
  const db = createAdminSupabase();
  const sampleTests = input.tests
    .filter((t) => t.isSample)
    .map((t) => ({ input: t.input, output: t.expectedOutput }));
  const fields = {
    title: input.title,
    statement_md: input.statementMd,
    languages: input.languages,
    time_limit_ms: input.timeLimitMs,
    memory_limit_kb: input.memoryLimitKb,
    test_visibility: input.testVisibility,
    sample_tests: sampleTests,
    updated_at: new Date().toISOString(),
  };

  if (id === null) {
    const { data, error } = await db.from('problems').insert(fields).select('id').single();
    if (error || !data) throw new Error(`insert problem failed: ${error?.message}`);
    await insertTests(data.id, input.tests);
    return { id: data.id };
  }

  const { data: existing, error: eErr } = await db
    .from('test_cases')
    .select('id, ord, input, expected_output')
    .eq('problem_id', id)
    .order('ord');
  if (eErr) throw new Error(`load tests failed: ${eErr.message}`);
  const old = (existing ?? []) as ExistingTest[];
  const contentChanged =
    old.length !== input.tests.length ||
    old.some((o, i) => o.input !== input.tests[i].input || o.expected_output !== input.tests[i].expectedOutput);

  // tests_updated_at chỉ đổi khi input/output của test đổi (để gắn nhãn "test đã sửa" cho bài nộp cũ).
  const patch = contentChanged ? { ...fields, tests_updated_at: new Date().toISOString() } : fields;
  const { data, error } = await db.from('problems').update(patch).eq('id', id).select('id').single();
  if (error || !data) throw new Error(`update problem failed: ${error?.message}`);

  if (contentChanged) {
    const { error: dErr } = await db.from('test_cases').delete().eq('problem_id', id);
    if (dErr) throw new Error(`delete tests failed: ${dErr.message}`);
    await insertTests(id, input.tests);
  } else {
    // Nội dung giữ nguyên: giữ id test để kết quả chấm cũ vẫn gắn với test, chỉ cập nhật cờ mẫu.
    for (const [i, o] of old.entries()) {
      const { error: uErr } = await db
        .from('test_cases')
        .update({ is_sample: input.tests[i].isSample, ord: i + 1 })
        .eq('id', o.id);
      if (uErr) throw new Error(`update test failed: ${uErr.message}`);
    }
  }
  return { id };
}

async function insertTests(problemId: string, tests: ProblemInput['tests']): Promise<void> {
  if (tests.length === 0) return;
  const { error } = await createAdminSupabase()
    .from('test_cases')
    .insert(
      tests.map((t, i) => ({
        problem_id: problemId,
        ord: i + 1,
        input: t.input,
        expected_output: t.expectedOutput,
        is_sample: t.isSample,
      })),
    );
  if (error) throw new Error(`insert tests failed: ${error.message}`);
}

export async function deleteProblem(id: string): Promise<void> {
  const { error } = await createAdminSupabase().from('problems').delete().eq('id', id);
  if (error) throw new Error(`delete problem failed: ${error.message}`);
}

export type ProblemListItem = {
  id: string;
  title: string;
  languages: string[];
  updated_at: string;
  testCount: number;
};

export async function listProblems(): Promise<ProblemListItem[]> {
  const { data, error } = await createAdminSupabase()
    .from('problems')
    .select('id, title, languages, updated_at, test_cases(count)')
    .order('updated_at', { ascending: false });
  if (error) throw new Error(`list problems failed: ${error.message}`);
  type Row = { id: string; title: string; languages: string[]; updated_at: string; test_cases: { count: number }[] };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    title: r.title,
    languages: r.languages,
    updated_at: r.updated_at,
    testCount: r.test_cases[0]?.count ?? 0,
  }));
}

export async function getProblemForEdit(id: string): Promise<(ProblemInput & { id: string }) | null> {
  const db = createAdminSupabase();
  const [{ data: p, error }, { data: tests, error: tErr }] = await Promise.all([
    db
      .from('problems')
      .select('id, title, statement_md, languages, time_limit_ms, memory_limit_kb, test_visibility')
      .eq('id', id)
      .maybeSingle(),
    db.from('test_cases').select('input, expected_output, is_sample').eq('problem_id', id).order('ord'),
  ]);
  if (error) throw new Error(`load problem failed: ${error.message}`);
  if (!p) return null;
  if (tErr) throw new Error(`load tests failed: ${tErr.message}`);
  return {
    id: p.id,
    title: p.title,
    statementMd: p.statement_md,
    languages: p.languages,
    timeLimitMs: p.time_limit_ms,
    memoryLimitKb: p.memory_limit_kb,
    testVisibility: p.test_visibility,
    tests: (tests ?? []).map((t) => ({ input: t.input, expectedOutput: t.expected_output, isSample: t.is_sample })),
  };
}
