import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import {
  bestPhysicsSubmission,
  buildPhysicsParentSummary,
  computePhysicsProgress,
} from "@/lib/physics/grade";
import { isLate } from "@/lib/summary";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { PhysicsTrackingGrid, type PhysicsSignalView, type PhysicsTrackingRow } from "./PhysicsTrackingGrid";

export const dynamic = "force-dynamic";

export default async function PhysicsTrackingPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  await requireTeacher();
  const { assignmentId } = await params;
  if (!z.uuid().safeParse(assignmentId).success) notFound();

  const db = createAdminSupabase();
  const { data: assignment } = await db
    .from("physics_assignments")
    .select("id, title, quiz_id, due_at, physics_quizzes(title)")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!assignment) notFound();

  const [{ data: questions }, { data: ass }, { data: subs }] = await Promise.all([
    db
      .from("physics_questions")
      .select("id, ord, kind, correct_answer")
      .eq("quiz_id", assignment.quiz_id)
      .order("ord"),
    db
      .from("physics_assignment_students")
      .select("student_id, profiles(display_name, username)")
      .eq("assignment_id", assignmentId),
    db
      .from("physics_submissions")
      .select("id, student_id, answers, results, correct_count, total_count, created_at, signals, flags, suspicion")
      .eq("assignment_id", assignmentId)
      .order("created_at", { ascending: false }),
  ]);

  const totalQuestions = (questions ?? []).length;
  const students = (
    (ass ?? []) as unknown as {
      student_id: string;
      profiles: { display_name: string; username: string } | null;
    }[]
  )
    .map((s) => ({
      id: s.student_id,
      name: s.profiles?.display_name ?? "?",
      username: s.profiles?.username ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));

  const now = new Date();
  const due = assignment.due_at ?? null;
  const rows: PhysicsTrackingRow[] = students.map((st) => {
    const mine = (subs ?? []).filter((s) => s.student_id === st.id);
    const prog = computePhysicsProgress(mine, totalQuestions, new Date(due ?? now), now);
    const best = bestPhysicsSubmission(mine);
    const bestWasLate = best ? isLate(best.created_at, due) : false;

    const suspicion = mine.reduce((m, s) => Math.max(m, s.suspicion ?? 0), 0);
    return {
      suspicion,
      studentId: st.id,
      name: st.name,
      username: st.username,
      bestCorrect: prog.bestCorrect,
      total: totalQuestions,
      state: prog.done ? "done" : prog.attempted ? "partial" : "none",
      late: bestWasLate,
      submissions: mine.map((s) => ({
        id: s.id,
        time: formatDateTime(new Date(s.created_at)),
        correctCount: s.correct_count,
        totalCount: s.total_count,
        late: isLate(s.created_at, due),
        answers: (s.answers ?? {}) as Record<string, string>,
        results: (s.results ?? {}) as Record<string, boolean>,
        suspicion: s.suspicion ?? 0,
        flags: (Array.isArray(s.flags) ? s.flags : []) as { questionId?: string; code: string; detail: string }[],
        signalQuestions: ((s.signals as { questions?: Record<string, PhysicsSignalView> } | null)?.questions ?? {}),
      })),
      summary: buildPhysicsParentSummary({
        assignmentTitle: assignment.title,
        bestCorrect: prog.bestCorrect,
        total: totalQuestions,
        attempted: prog.attempted,
        bestWasLate,
      }),
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/ly/giao-bai" className="text-primary hover:underline">
          Quay lại giao bài Lý
        </Link>
        <h1 className="text-2xl font-bold">{assignment.title}</h1>
        {due ? <p className="text-muted-foreground">Hạn: {formatDateTime(new Date(due))}</p> : null}
      </div>
      <PhysicsTrackingGrid
        questions={(questions ?? []).map((q) => ({
          id: q.id,
          ord: q.ord,
          kind: q.kind,
          correctAnswer: q.correct_answer,
        }))}
        rows={rows}
      />
    </div>
  );
}
