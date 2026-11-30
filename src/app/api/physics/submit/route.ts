import { z } from "zod";
import { isResponse, requireStudentApi } from "@/lib/auth";
import { gradePhysicsQuiz, type PhysicsQuestionKind } from "@/lib/physics/grade";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const maxDuration = 60;

const bodySchema = z.object({
  assignmentId: z.uuid(),
  answers: z.record(z.string(), z.string()),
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

  const { assignmentId, answers } = parsed.data;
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
    .select("id, quiz_id")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!assignment) {
    return Response.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
  }

  const { data: questions, error: qErr } = await db
    .from("physics_questions")
    .select("id, kind, correct_answer, explanation_md")
    .eq("quiz_id", assignment.quiz_id)
    .order("ord");
  if (qErr || !questions) {
    return Response.json({ error: "Không tải được câu hỏi." }, { status: 500 });
  }

  const gradable = questions.map((q) => ({
    id: q.id,
    kind: q.kind as PhysicsQuestionKind,
    correct_answer: q.correct_answer,
  }));
  const { results, correctCount, totalCount } = gradePhysicsQuiz(gradable, answers);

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

  const correctAnswers: Record<string, string> = {};
  const explanations: Record<string, string> = {};
  for (const q of questions) {
    correctAnswers[q.id] = q.correct_answer;
    if (q.explanation_md) explanations[q.id] = q.explanation_md;
  }

  return Response.json({
    submissionId: sub.submission_id,
    createdAt: sub.created_at,
    correctCount,
    totalCount,
    attemptsUsed: sub.attempts_used,
    maxAttempts: sub.max_attempts,
    results,
    correctAnswers,
    explanations,
  });
}
