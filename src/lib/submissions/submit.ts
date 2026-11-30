import 'server-only';
import { createAdminSupabase } from '@/lib/supabase/admin';
import type { Language } from '@/lib/judge';
import { checkSource, type SubmitError } from './messages';

export type { SubmitError } from './messages';

export type CreateSubmissionInput = {
  studentId: string;
  problemId: string;
  assignmentId: string | null;
  language: Language;
  source: string;
};

/**
 * Validates (too_large, empty, language_not_allowed, no_tests, not_assigned in that order),
 * then supersedes older queued submissions and inserts the new one atomically (RPC).
 * not_assigned is skipped when assignmentId is null (teacher test submit); callers must not
 * let a student pass null.
 */
export async function createSubmission(
  i: CreateSubmissionInput,
): Promise<{ id: string } | { error: SubmitError }> {
  const bad = checkSource(i.source);
  if (bad) return { error: bad };

  const db = createAdminSupabase();
  const { data: problem, error: pErr } = await db
    .from('problems')
    .select('languages')
    .eq('id', i.problemId)
    .maybeSingle();
  if (pErr) throw new Error(`load problem failed: ${pErr.message}`);
  if (!problem || !(problem.languages as string[]).includes(i.language)) {
    return { error: 'language_not_allowed' };
  }

  const { count, error: cErr } = await db
    .from('test_cases')
    .select('id', { count: 'exact', head: true })
    .eq('problem_id', i.problemId);
  if (cErr) throw new Error(`count tests failed: ${cErr.message}`);
  if (!count) return { error: 'no_tests' };

  if (i.assignmentId !== null) {
    const [{ count: s, error: e1 }, { count: p, error: e2 }] = await Promise.all([
      db
        .from('assignment_students')
        .select('student_id', { count: 'exact', head: true })
        .eq('assignment_id', i.assignmentId)
        .eq('student_id', i.studentId),
      db
        .from('assignment_problems')
        .select('problem_id', { count: 'exact', head: true })
        .eq('assignment_id', i.assignmentId)
        .eq('problem_id', i.problemId),
    ]);
    if (e1 || e2) throw new Error(`assignment check failed: ${(e1 ?? e2)!.message}`);
    if (!s || !p) return { error: 'not_assigned' };
  }

  const { data, error } = await db.rpc('create_submission', {
    p_student: i.studentId,
    p_problem: i.problemId,
    p_assignment: i.assignmentId,
    p_language: i.language,
    p_source: i.source,
  });
  if (error || !data) throw new Error(`create_submission failed: ${error?.message}`);
  return { id: data as string };
}
