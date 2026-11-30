import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Markdown } from "@/components/Markdown";
import { requireStudent } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { shouldReveal, type PhysicsOption, type PhysicsQuestionKind, type RevealMode } from "@/lib/physics/grade";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { PhysicsQuizPlayer, type StudentPhysicsQuestion } from "./PhysicsQuizPlayer";

export const dynamic = "force-dynamic";

export default async function PhysicsAssignmentPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const profile = await requireStudent();
  const { assignmentId } = await params;
  if (!z.uuid().safeParse(assignmentId).success) notFound();

  const supabase = await createServerSupabase();
  // RLS kiểm tra học sinh có được giao bài này không
  const { data: assignment } = await supabase
    .from("physics_assignments")
    .select("id, title, quiz_id, due_at, max_attempts, reveal_mode, physics_quizzes(title, description_md)")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!assignment) notFound();

  const rawQuiz = assignment.physics_quizzes as unknown as
    | { title: string; description_md: string }
    | { title: string; description_md: string }[]
    | null;
  const quiz = Array.isArray(rawQuiz) ? (rawQuiz[0] ?? null) : rawQuiz;

  // Lấy câu hỏi bằng service role, KHÔNG lấy correct_answer hay explanation_md
  const db = createAdminSupabase();
  const [{ data: questions }, { data: subs }] = await Promise.all([
    db
      .from("physics_questions")
      .select("id, ord, kind, prompt_md, note_md, image_url, options")
      .eq("quiz_id", assignment.quiz_id)
      .order("ord"),
    supabase
      .from("physics_submissions")
      .select("correct_count")
      .eq("assignment_id", assignmentId)
      .eq("student_id", profile.id),
  ]);

  const studentQuestions: StudentPhysicsQuestion[] = (questions ?? []).map((q) => ({
    id: q.id,
    ord: q.ord,
    kind: q.kind as PhysicsQuestionKind,
    prompt_md: q.prompt_md,
    note_md: q.note_md ?? "",
    image_url: q.image_url,
    options: (Array.isArray(q.options) ? q.options : []) as PhysicsOption[],
  }));

  const bestCorrect =
    subs && subs.length > 0 ? subs.reduce((m, s) => Math.max(m, s.correct_count), 0) : null;
  const attemptsUsed = subs ? subs.length : 0;

  // Đáp án chỉ được gửi xuống client khi server xác nhận được phép hiện.
  const revealMode = (assignment.reveal_mode ?? "after_attempts") as RevealMode;
  const revealed =
    attemptsUsed > 0 &&
    shouldReveal(revealMode, {
      correctCount: bestCorrect ?? 0,
      totalCount: studentQuestions.length,
      attemptsUsed,
      maxAttempts: assignment.max_attempts,
      dueAt: assignment.due_at ? new Date(assignment.due_at) : null,
      now: new Date(),
    });
  let initialReveal: { correctAnswers: Record<string, string>; explanations: Record<string, string> } | null = null;
  if (revealed) {
    const { data: answerRows } = await db
      .from("physics_questions")
      .select("id, correct_answer, explanation_md")
      .eq("quiz_id", assignment.quiz_id);
    const correctAnswers: Record<string, string> = {};
    const explanations: Record<string, string> = {};
    for (const r of answerRows ?? []) {
      correctAnswers[r.id] = r.correct_answer;
      if (r.explanation_md) explanations[r.id] = r.explanation_md;
    }
    initialReveal = { correctAnswers, explanations };
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/ly" className="text-base text-primary hover:underline">
          ← Quay lại danh sách bài Lý
        </Link>
        <h1 className="text-[32px] leading-tight font-bold">{assignment.title}</h1>
        <p className="text-base text-muted-foreground">
          {assignment.due_at
            ? `Hạn nộp: ${formatDateTime(new Date(assignment.due_at))}`
            : "Không có hạn nộp"}
        </p>
        {quiz?.description_md ? (
          <div className="rounded-2xl border bg-card p-4">
            <Markdown>{quiz.description_md}</Markdown>
          </div>
        ) : null}
      </div>

      <PhysicsQuizPlayer
        assignmentId={assignmentId}
        questions={studentQuestions}
        bestCorrect={bestCorrect}
        attemptsUsed={attemptsUsed}
        maxAttempts={assignment.max_attempts}
        revealMode={revealMode}
        hasDue={Boolean(assignment.due_at)}
        initialReveal={initialReveal}
      />
    </div>
  );
}
