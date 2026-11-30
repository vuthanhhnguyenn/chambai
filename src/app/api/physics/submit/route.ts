import { z } from "zod";
import { isResponse, requireStudentApi } from "@/lib/auth";
import {
  gradePhysicsQuiz,
  shouldReveal,
  type PhysicsQuestionKind,
  type RevealMode,
} from "@/lib/physics/grade";
import { assessSignals, sanitizeSignals } from "@/lib/physics/signals";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const maxDuration = 60;

const bodySchema = z.object({
  assignmentId: z.uuid(),
  answers: z
    .record(z.string().max(64), z.string().max(500))
    .refine((a) => Object.keys(a).length <= 100, "Quá nhiều đáp án."),
  signals: z.unknown().optional(),
});

export async function POST(req: Request) {
  const student = await requireStudentApi();
  if (isResponse(student)) return student;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "Dữ liệu nộp bài không hợp lệ." }, { status: 400 });
  }

  const { assignmentId, answers: rawAnswers, signals: rawSignals } = parsed.data;
  const db = createAdminSupabase();

  // Kiểm tra học sinh có được giao bài này không
  const { data: assigned } = await db
    .from("physics_assignment_students")
    .select("assignment_id")
    .eq("assignment_id", assignmentId)
    .eq("student_id", student.id)
    .maybeSingle();
  if (!assigned) {
    return Response.json({ error: "Em không có quyền nộp bài này." }, { status: 403 });
  }

  const { data: assignment } = await db
    .from("physics_assignments")
    .select("id, quiz_id, due_at, reveal_mode")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!assignment) {
    return Response.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
  }

  const { data: questions, error: qErr } = await db
    .from("physics_questions")
    .select("id, kind, prompt_md, min_seconds, correct_answer, explanation_md")
    .eq("quiz_id", assignment.quiz_id)
    .order("ord");
  if (qErr || !questions) {
    return Response.json({ error: "Không tải được câu hỏi." }, { status: 500 });
  }

  if (questions.length === 0) {
    return Response.json({ error: "Đề này chưa có câu hỏi." }, { status: 400 });
  }

  // Chỉ giữ đáp án của các câu thuộc đề, bỏ mọi khóa lạ.
  const ids = new Set(questions.map((q) => q.id));
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawAnswers)) {
    if (ids.has(k)) answers[k] = v;
  }

  const gradable = questions.map((q) => ({
    id: q.id,
    kind: q.kind as PhysicsQuestionKind,
    correct_answer: q.correct_answer,
  }));
  const { results, correctCount, totalCount } = gradePhysicsQuiz(gradable, answers);

  // Tín hiệu chỉ để giáo viên xem lại; lỗi ở đây không được làm hỏng việc nộp bài.
  let cleanSignals: ReturnType<typeof sanitizeSignals> | Record<string, never> = {};
  let flags: ReturnType<typeof assessSignals>["flags"] = [];
  let suspicion = 0;
  try {
    cleanSignals = sanitizeSignals(rawSignals, questions.map((q) => q.id));
    const assessed = assessSignals(
      questions.map((q) => ({
        id: q.id,
        kind: q.kind as PhysicsQuestionKind,
        prompt_md: q.prompt_md ?? "",
        min_seconds: q.min_seconds ?? null,
      })),
      cleanSignals as ReturnType<typeof sanitizeSignals>,
      answers,
      results,
    );
    flags = assessed.flags;
    suspicion = assessed.suspicion;
  } catch {
    cleanSignals = {};
    flags = [];
    suspicion = 0;
  }

  type SubmitAttemptRow = {
    submission_id: string;
    created_at: string;
    attempts_used: number;
    max_attempts: number | null;
  };
  const { data: rpcData, error: rpcErr } = await db.rpc("submit_physics_attempt", {
    p_student: student.id,
    p_assignment: assignmentId,
    p_quiz: assignment.quiz_id,
    p_answers: answers,
    p_results: results,
    p_correct_count: correctCount,
    p_total_count: totalCount,
    p_signals: cleanSignals,
    p_flags: flags,
    p_suspicion: suspicion,
  });
  if (rpcErr) {
    const msg = rpcErr.message ?? "";
    if (msg.includes("NOT_ASSIGNED")) {
      return Response.json({ error: "Em không có quyền nộp bài này." }, { status: 403 });
    }
    if (msg.includes("NOT_FOUND")) {
      return Response.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
    }
    const maxMatch = msg.match(/MAX_ATTEMPTS_REACHED:(\d+\/\d+)/);
    if (maxMatch || msg.includes("MAX_ATTEMPTS_REACHED")) {
      const detail = maxMatch ? ` (${maxMatch[1]} lần)` : "";
      return Response.json({ error: `Em đã hết lượt làm bài${detail}.` }, { status: 400 });
    }
    return Response.json({ error: `Lưu bài thất bại: ${msg}` }, { status: 500 });
  }

  const sub = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as SubmitAttemptRow | undefined;
  if (!sub) {
    return Response.json({ error: "Lưu bài thất bại: Không nhận được kết quả từ máy chủ." }, { status: 500 });
  }

  // Chế độ hiện đáp án do giáo viên chọn cho từng bài giao (xem shouldReveal).
  const revealMode = (assignment.reveal_mode ?? "after_attempts") as RevealMode;
  const revealed = shouldReveal(revealMode, {
    correctCount,
    totalCount,
    attemptsUsed: sub.attempts_used,
    maxAttempts: sub.max_attempts,
    dueAt: assignment.due_at ? new Date(assignment.due_at) : null,
    now: new Date(),
  });
  const correctAnswers: Record<string, string> = {};
  const explanations: Record<string, string> = {};
  if (revealed) {
    for (const q of questions) {
      correctAnswers[q.id] = q.correct_answer;
      if (q.explanation_md) explanations[q.id] = q.explanation_md;
    }
  }

  return Response.json({
    submissionId: sub.submission_id,
    createdAt: sub.created_at,
    correctCount,
    totalCount,
    attemptsUsed: sub.attempts_used,
    maxAttempts: sub.max_attempts,
    results,
    revealed,
    revealMode,
    correctAnswers,
    explanations,
  });
}
