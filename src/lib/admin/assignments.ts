import 'server-only';
import { z } from 'zod';
import { createAdminSupabase } from '@/lib/supabase/admin';

export const assignmentInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  dueAt: z.iso.datetime({ offset: true }),
  problemIds: z.array(z.uuid()).min(1),
  studentIds: z.array(z.uuid()).min(1),
});

export type AssignmentInput = z.infer<typeof assignmentInputSchema>;

/** Gọi sau khi đã kiểm tra quyền giáo viên (requireTeacher) ở server action. */
export async function saveAssignment(id: string | null, raw: AssignmentInput): Promise<{ id: string }> {
  const input = assignmentInputSchema.parse(raw);
  const problemIds = [...new Set(input.problemIds)]; // giữ thứ tự, bỏ trùng
  const studentIds = [...new Set(input.studentIds)];
  const db = createAdminSupabase();
  const fields = { title: input.title, due_at: new Date(input.dueAt).toISOString() };

  let assignmentId = id;
  if (id === null) {
    const { data, error } = await db.from('assignments').insert(fields).select('id').single();
    if (error || !data) throw new Error(`insert assignment failed: ${error?.message}`);
    assignmentId = data.id;
  } else {
    const { data, error } = await db.from('assignments').update(fields).eq('id', id).select('id').single();
    if (error || !data) throw new Error(`update assignment failed: ${error?.message}`);
    for (const table of ['assignment_problems', 'assignment_students'] as const) {
      const { error: dErr } = await db.from(table).delete().eq('assignment_id', id);
      if (dErr) throw new Error(`clear ${table} failed: ${dErr.message}`);
    }
  }

  const { error: pErr } = await db
    .from('assignment_problems')
    .insert(problemIds.map((problem_id, i) => ({ assignment_id: assignmentId, problem_id, ord: i + 1 })));
  if (pErr) throw new Error(`insert assignment_problems failed: ${pErr.message}`);
  const { error: sErr } = await db
    .from('assignment_students')
    .insert(studentIds.map((student_id) => ({ assignment_id: assignmentId, student_id })));
  if (sErr) throw new Error(`insert assignment_students failed: ${sErr.message}`);
  return { id: assignmentId! };
}

export type AssignmentListItem = {
  id: string;
  title: string;
  due_at: string | null;
  problemCount: number;
  studentCount: number;
};

export async function listAssignments(): Promise<AssignmentListItem[]> {
  const { data, error } = await createAdminSupabase()
    .from('assignments')
    .select('id, title, due_at, assignment_problems(count), assignment_students(count)')
    .order('due_at', { ascending: false });
  if (error) throw new Error(`list assignments failed: ${error.message}`);
  type Row = {
    id: string;
    title: string;
    due_at: string | null;
    assignment_problems: { count: number }[];
    assignment_students: { count: number }[];
  };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    title: r.title,
    due_at: r.due_at,
    problemCount: r.assignment_problems[0]?.count ?? 0,
    studentCount: r.assignment_students[0]?.count ?? 0,
  }));
}

export async function getAssignmentForEdit(id: string): Promise<AssignmentInput | null> {
  const db = createAdminSupabase();
  const { data: a, error } = await db.from('assignments').select('id, title, due_at').eq('id', id).maybeSingle();
  if (error) throw new Error(`load assignment failed: ${error.message}`);
  if (!a) return null;
  const [{ data: ps, error: e1 }, { data: ss, error: e2 }] = await Promise.all([
    db.from('assignment_problems').select('problem_id').eq('assignment_id', id).order('ord'),
    db.from('assignment_students').select('student_id').eq('assignment_id', id),
  ]);
  if (e1 || e2) throw new Error(`load assignment links failed: ${(e1 ?? e2)!.message}`);
  return {
    title: a.title,
    dueAt: a.due_at ?? new Date().toISOString(),
    problemIds: (ps ?? []).map((p) => p.problem_id),
    studentIds: (ss ?? []).map((s) => s.student_id),
  };
}

/** Giờ Việt Nam là UTC+7: "2026-12-01T18:00" (datetime-local) -> ISO. */
export function vnLocalToIso(local: string): string {
  return new Date(`${local}:00+07:00`).toISOString();
}

/** ISO -> giá trị cho input datetime-local theo giờ Việt Nam. */
export function isoToVnLocal(iso: string): string {
  return new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16);
}
