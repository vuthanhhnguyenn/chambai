import "server-only";
import { z } from "zod";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { REVEAL_MODES, type PhysicsOption, type PhysicsQuestionKind, type RevealMode } from "@/lib/physics/grade";

export const physicsQuestionSchema = z.object({
  id: z.string().optional(),
  kind: z.enum(["mcq", "fill"]),
  prompt_md: z.string().trim().min(1, "Nội dung câu hỏi không được trống"),
  note_md: z.string().optional().default(""),
  image_url: z.string().trim().nullable().optional(),
  options: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        text: z.string(),
      }),
    )
    .default([]),
  correct_answer: z.string().trim().min(1, "Cần nhập đáp án đúng"),
  explanation_md: z.string().optional().default(""),
  min_seconds: z.number().int().min(1).max(600).nullable().optional().default(null),
});

export const physicsQuizInputSchema = z.object({
  title: z.string().trim().min(1, "Tiêu đề không được trống").max(200),
  description_md: z.string().optional().default(""),
  questions: z.array(physicsQuestionSchema).min(1, "Cần ít nhất 1 câu hỏi"),
});

export type PhysicsQuestionInput = z.infer<typeof physicsQuestionSchema>;
export type PhysicsQuizInput = z.infer<typeof physicsQuizInputSchema>;

export async function savePhysicsQuiz(id: string | null, raw: PhysicsQuizInput): Promise<{ id: string }> {
  const input = physicsQuizInputSchema.parse(raw);
  const db = createAdminSupabase();
  const now = new Date().toISOString();

  let quizId = id;
  if (id === null) {
    const { data, error } = await db
      .from("physics_quizzes")
      .insert({ title: input.title, description_md: input.description_md })
      .select("id")
      .single();
    if (error || !data) throw new Error(`insert physics_quizzes failed: ${error?.message}`);
    quizId = data.id;
  } else {
    const { data, error } = await db
      .from("physics_quizzes")
      .update({ title: input.title, description_md: input.description_md, updated_at: now })
      .eq("id", id)
      .select("id")
      .single();
    if (error || !data) throw new Error(`update physics_quizzes failed: ${error?.message}`);
    const { error: delErr } = await db.from("physics_questions").delete().eq("quiz_id", id);
    if (delErr) throw new Error(`clear physics_questions failed: ${delErr.message}`);
  }

  const rows = input.questions.map((q, idx) => ({
    quiz_id: quizId!,
    ord: idx + 1,
    kind: q.kind,
    prompt_md: q.prompt_md,
    note_md: q.note_md ?? "",
    image_url: q.image_url ? q.image_url : null,
    options: q.kind === "mcq" ? q.options : [],
    correct_answer: q.correct_answer,
    explanation_md: q.explanation_md ?? "",
    min_seconds: q.min_seconds ?? null,
  }));

  const { error: qErr } = await db.from("physics_questions").insert(rows);
  if (qErr) throw new Error(`insert physics_questions failed: ${qErr.message}`);

  return { id: quizId! };
}

export type PhysicsQuizListItem = {
  id: string;
  title: string;
  questionCount: number;
  updated_at: string;
};

export async function listPhysicsQuizzes(): Promise<PhysicsQuizListItem[]> {
  const { data, error } = await createAdminSupabase()
    .from("physics_quizzes")
    .select("id, title, updated_at, physics_questions(count)")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`list physics_quizzes failed: ${error.message}`);

  type Row = {
    id: string;
    title: string;
    updated_at: string;
    physics_questions: { count: number }[];
  };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    title: r.title,
    updated_at: r.updated_at,
    questionCount: r.physics_questions[0]?.count ?? 0,
  }));
}

export async function getPhysicsQuizForEdit(id: string): Promise<PhysicsQuizInput | null> {
  const db = createAdminSupabase();
  const { data: quiz, error } = await db
    .from("physics_quizzes")
    .select("id, title, description_md")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`load physics_quiz failed: ${error.message}`);
  if (!quiz) return null;

  const { data: questions, error: qErr } = await db
    .from("physics_questions")
    .select("id, kind, prompt_md, note_md, image_url, options, correct_answer, explanation_md, min_seconds")
    .eq("quiz_id", id)
    .order("ord");
  if (qErr) throw new Error(`load physics_questions failed: ${qErr.message}`);

  return {
    title: quiz.title,
    description_md: quiz.description_md ?? "",
    questions: (questions ?? []).map((q) => ({
      id: q.id,
      kind: q.kind as PhysicsQuestionKind,
      prompt_md: q.prompt_md,
      note_md: q.note_md ?? "",
      image_url: q.image_url,
      options: (Array.isArray(q.options) ? q.options : []) as PhysicsOption[],
      correct_answer: q.correct_answer,
      explanation_md: q.explanation_md ?? "",
      min_seconds: q.min_seconds ?? null,
    })),
  };
}

export async function deletePhysicsQuiz(id: string): Promise<void> {
  const { error } = await createAdminSupabase().from("physics_quizzes").delete().eq("id", id);
  if (error) throw new Error(`delete physics_quiz failed: ${error.message}`);
}

export const physicsAssignmentInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  quizId: z.uuid(),
  dueAt: z.iso.datetime({ offset: true }),
  maxAttempts: z.number().int().min(1).nullable().optional().default(null),
  revealMode: z.enum(REVEAL_MODES as [RevealMode, ...RevealMode[]]).default("after_attempts"),
  studentIds: z.array(z.uuid()).min(1),
});

export type PhysicsAssignmentInput = z.infer<typeof physicsAssignmentInputSchema>;

export async function savePhysicsAssignment(
  id: string | null,
  raw: PhysicsAssignmentInput,
): Promise<{ id: string }> {
  const input = physicsAssignmentInputSchema.parse(raw);
  const studentIds = [...new Set(input.studentIds)];
  const db = createAdminSupabase();
  const fields = {
    title: input.title,
    quiz_id: input.quizId,
    due_at: new Date(input.dueAt).toISOString(),
    max_attempts: input.maxAttempts ?? null,
    reveal_mode: input.revealMode,
  };

  let assignmentId = id;
  if (id === null) {
    const { data, error } = await db.from("physics_assignments").insert(fields).select("id").single();
    if (error || !data) throw new Error(`insert physics_assignments failed: ${error?.message}`);
    assignmentId = data.id;
  } else {
    const { data, error } = await db
      .from("physics_assignments")
      .update(fields)
      .eq("id", id)
      .select("id")
      .single();
    if (error || !data) throw new Error(`update physics_assignments failed: ${error?.message}`);
    const { error: dErr } = await db
      .from("physics_assignment_students")
      .delete()
      .eq("assignment_id", id);
    if (dErr) throw new Error(`clear physics_assignment_students failed: ${dErr.message}`);
  }

  const { error: sErr } = await db
    .from("physics_assignment_students")
    .insert(studentIds.map((student_id) => ({ assignment_id: assignmentId!, student_id })));
  if (sErr) throw new Error(`insert physics_assignment_students failed: ${sErr.message}`);

  return { id: assignmentId! };
}

export type PhysicsAssignmentListItem = {
  id: string;
  title: string;
  quizTitle: string;
  due_at: string | null;
  max_attempts: number | null;
  studentCount: number;
};

export async function listPhysicsAssignments(): Promise<PhysicsAssignmentListItem[]> {
  const { data, error } = await createAdminSupabase()
    .from("physics_assignments")
    .select("id, title, due_at, max_attempts, physics_quizzes(title), physics_assignment_students(count)")
    .order("due_at", { ascending: false });
  if (error) throw new Error(`list physics_assignments failed: ${error.message}`);

  type Row = {
    id: string;
    title: string;
    due_at: string | null;
    max_attempts: number | null;
    physics_quizzes: { title: string } | null;
    physics_assignment_students: { count: number }[];
  };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    title: r.title,
    quizTitle: r.physics_quizzes?.title ?? "?",
    due_at: r.due_at,
    max_attempts: r.max_attempts,
    studentCount: r.physics_assignment_students[0]?.count ?? 0,
  }));
}

export async function getPhysicsAssignmentForEdit(id: string): Promise<PhysicsAssignmentInput | null> {
  const db = createAdminSupabase();
  const [{ data: a, error }, { data: ss, error: sErr }] = await Promise.all([
    db
      .from("physics_assignments")
      .select("id, title, quiz_id, due_at, max_attempts, reveal_mode")
      .eq("id", id)
      .maybeSingle(),
    db
      .from("physics_assignment_students")
      .select("student_id")
      .eq("assignment_id", id),
  ]);
  if (error) throw new Error(`load physics_assignment failed: ${error.message}`);
  if (sErr) throw new Error(`load physics_assignment_students failed: ${sErr.message}`);
  if (!a) return null;

  return {
    title: a.title,
    quizId: a.quiz_id,
    dueAt: a.due_at ?? new Date().toISOString(),
    maxAttempts: a.max_attempts ?? null,
    revealMode: (a.reveal_mode ?? "after_attempts") as RevealMode,
    studentIds: (ss ?? []).map((s) => s.student_id),
  };
}
