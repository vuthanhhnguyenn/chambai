import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Markdown } from "@/components/Markdown";
import { requireStudent } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import type { PhysicsOption, PhysicsQuestionKind } from "@/lib/physics/grade";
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
    .select("id, title, quiz_id, due_at, max_attempts, physics_quizzes(title, description_md)")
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
      />
    </div>
  );
}
