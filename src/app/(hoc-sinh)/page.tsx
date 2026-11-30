import { FadeUpList } from "@/components/motion/FadeUpList";
import { ProblemCard } from "@/components/ProblemCard";
import { ProgressBar } from "@/components/ProgressBar";
import { requireStudent } from "@/lib/auth";
import {
  computeProblemProgress,
  weeklyProgress,
  type ProblemProgress,
} from "@/lib/progress";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type APRow = {
  assignment_id: string;
  problem_id: string;
  assignments: { id: string; due_at: string | null } | null;
  problems: { id: string; title: string } | null;
};

export default async function HomePage() {
  const profile = await requireStudent();
  const supabase = await createServerSupabase();
  const now = new Date();

  // RLS chỉ trả các bài được giao cho học sinh này.
  const [{ data: aps }, { data: subs }] = await Promise.all([
    supabase
      .from("assignment_problems")
      .select("assignment_id, problem_id, assignments(id, due_at), problems(id, title)")
      .returns<APRow[]>(),
    supabase
      .from("submissions")
      .select("assignment_id, problem_id, passed_count, status, created_at")
      .eq("student_id", profile.id),
  ]);
  const rows = (aps ?? []).filter((r) => r.assignments && r.problems);

  // Số test mỗi bài: học sinh không đọc được test_cases, chỉ lấy số đếm bằng service role.
  const totals = new Map<string, number>();
  if (rows.length > 0) {
    const { data: tcs } = await createAdminSupabase()
      .from("test_cases")
      .select("problem_id")
      .in("problem_id", [...new Set(rows.map((r) => r.problem_id))]);
    for (const t of tcs ?? []) totals.set(t.problem_id, (totals.get(t.problem_id) ?? 0) + 1);
  }

  const items: ProblemProgress[] = rows.map((r) => {
    const dueAt = new Date(r.assignments!.due_at ?? now);
    const mine = (subs ?? []).filter(
      (s) => s.assignment_id === r.assignment_id && s.problem_id === r.problem_id,
    );
    const total = totals.get(r.problem_id) ?? 0;
    return {
      assignmentId: r.assignment_id,
      problemId: r.problem_id,
      title: r.problems!.title,
      dueAt,
      total,
      ...computeProblemProgress(mine, total, dueAt, now),
    };
  });
  items.sort(
    (a, b) => Number(a.done) - Number(b.done) || a.dueAt.getTime() - b.dueAt.getTime(),
  );

  const week = weeklyProgress(items, now);

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-[32px] leading-tight font-bold">Chào {profile.display_name}!</h1>
        <p className="text-lg font-medium">
          Tuần này đã xong {week.done}/{week.total} bài
        </p>
        <ProgressBar done={week.done} total={week.total} />
      </section>

      {items.length === 0 ? (
        <p className="rounded-3xl border bg-card p-8 text-center text-lg">
          Chưa có bài tập mới. Em nghỉ ngơi nhé!
        </p>
      ) : (
        <FadeUpList className="space-y-4" hover>
          {items.map((item) => (
            <ProblemCard key={`${item.assignmentId}:${item.problemId}`} item={item} />
          ))}
        </FadeUpList>
      )}
    </div>
  );
}
