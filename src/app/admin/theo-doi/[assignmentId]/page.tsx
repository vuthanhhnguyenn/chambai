import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { computeProblemProgress } from "@/lib/progress";
import { bestSubmission, buildParentSummary, isLate, type SummaryProblem } from "@/lib/summary";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { TrackingGrid, type TrackingRow } from "./TrackingGrid";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  compile_error: "Lỗi biên dịch",
  queued: "Đang chờ chấm",
  judging: "Đang chấm",
  system_error: "Lỗi hệ thống",
  superseded: "Đã thay thế",
};

export default async function TrackingPage({ params }: { params: Promise<{ assignmentId: string }> }) {
  await requireTeacher();
  const { assignmentId } = await params;
  if (!z.uuid().safeParse(assignmentId).success) notFound();

  const db = createAdminSupabase();
  const { data: assignment } = await db
    .from("assignments")
    .select("id, title, due_at")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!assignment) notFound();

  const [{ data: aps }, { data: ass }, { data: subs }] = await Promise.all([
    db
      .from("assignment_problems")
      .select("problem_id, ord, problems(title, tests_updated_at)")
      .eq("assignment_id", assignmentId)
      .order("ord"),
    db.from("assignment_students").select("student_id, profiles(display_name, username)").eq("assignment_id", assignmentId),
    db
      .from("submissions")
      .select("id, student_id, problem_id, status, passed_count, total_count, created_at, judged_at")
      .eq("assignment_id", assignmentId)
      .order("created_at"),
  ]);

  const problems = ((aps ?? []) as unknown as {
    problem_id: string;
    problems: { title: string; tests_updated_at: string } | null;
  }[]).map((a) => ({ id: a.problem_id, title: a.problems?.title ?? "?", testsUpdatedAt: a.problems?.tests_updated_at ?? "" }));

  const { data: testRows } = await db.from("test_cases").select("problem_id").in("problem_id", problems.map((p) => p.id));
  const totals = new Map<string, number>();
  for (const t of testRows ?? []) totals.set(t.problem_id, (totals.get(t.problem_id) ?? 0) + 1);

  const students = ((ass ?? []) as unknown as {
    student_id: string;
    profiles: { display_name: string; username: string } | null;
  }[])
    .map((s) => ({ id: s.student_id, name: s.profiles?.display_name ?? "?", username: s.profiles?.username ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));

  const now = new Date();
  const due = assignment.due_at ?? null;
  const rows: TrackingRow[] = students.map((st) => {
    const summaryProblems: SummaryProblem[] = [];
    const cells = problems.map((p) => {
      const mine = (subs ?? []).filter((s) => s.student_id === st.id && s.problem_id === p.id);
      const total = totals.get(p.id) ?? 0;
      const prog = computeProblemProgress(mine, total, new Date(due ?? now), now);
      const best = bestSubmission(mine);
      const bestWasLate = best ? isLate(best.created_at, due) : false;
      const stale = !!best?.judged_at && !!p.testsUpdatedAt && best.judged_at < p.testsUpdatedAt;
      summaryProblems.push({
        title: p.title,
        bestPassed: prog.bestPassed,
        total,
        attempted: prog.attempted,
        bestWasLate,
      });
      return {
        problemId: p.id,
        bestPassed: prog.bestPassed,
        total,
        state: prog.done ? ("done" as const) : prog.attempted ? ("partial" as const) : ("none" as const),
        late: bestWasLate,
        stale,
        submissions: mine
          .slice()
          .reverse()
          .map((s) => ({
            id: s.id,
            time: formatDateTime(new Date(s.created_at)),
            label: s.status === "done" ? `${s.passed_count}/${s.total_count}` : (STATUS_LABEL[s.status] ?? s.status),
            late: isLate(s.created_at, due),
          })),
      };
    });
    return {
      studentId: st.id,
      name: st.name,
      username: st.username,
      cells,
      summary: buildParentSummary({ assignmentTitle: assignment.title, problems: summaryProblems }),
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/giao-bai" className="text-primary hover:underline">
          Quay lại giao bài
        </Link>
        <h1 className="text-2xl font-bold">{assignment.title}</h1>
        {due ? <p className="text-muted-foreground">Hạn: {formatDateTime(new Date(due))}</p> : null}
      </div>
      <TrackingGrid problems={problems.map((p) => ({ id: p.id, title: p.title }))} rows={rows} />
    </div>
  );
}
