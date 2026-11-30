import Link from "next/link";
import { CheckCircle2Icon, FlameIcon, RocketIcon } from "lucide-react";
import { FadeUpList } from "@/components/motion/FadeUpList";
import { ProgressBar } from "@/components/ProgressBar";
import { Stars } from "@/components/Stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireStudent } from "@/lib/auth";
import { formatDue } from "@/lib/format";
import { computePhysicsProgress } from "@/lib/physics/grade";
import { weekRange } from "@/lib/progress";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  title: string;
  quiz_id: string;
  due_at: string | null;
  max_attempts: number | null;
};

type PhysicsCardItem = {
  assignmentId: string;
  quizId: string;
  title: string;
  dueAt: Date | null;
  total: number;
  bestCorrect: number;
  attempted: boolean;
  done: boolean;
  overdue: boolean;
  attemptsUsed: number;
  maxAttempts: number | null;
};

function statusIcon(item: Pick<PhysicsCardItem, "done" | "attempted">) {
  if (item.done) {
    return (
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent/25 text-accent-foreground">
        <CheckCircle2Icon className="size-8 text-emerald-600" />
      </span>
    );
  }
  if (item.attempted) {
    return (
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-orange-100">
        <FlameIcon className="size-8 text-orange-500" />
      </span>
    );
  }
  return (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/10">
      <RocketIcon className="size-8 text-primary" />
    </span>
  );
}

export default async function PhysicsHomePage() {
  const profile = await requireStudent();
  const supabase = await createServerSupabase();
  const now = new Date();

  const [{ data: assignments }, { data: subs }] = await Promise.all([
    supabase
      .from("physics_assignments")
      .select("id, title, quiz_id, due_at, max_attempts")
      .returns<Row[]>(),
    supabase
      .from("physics_submissions")
      .select("assignment_id, correct_count, created_at")
      .eq("student_id", profile.id),
  ]);

  const rows = assignments ?? [];
  const totals = new Map<string, number>();
  if (rows.length > 0) {
    const { data: qs } = await createAdminSupabase()
      .from("physics_questions")
      .select("quiz_id")
      .in("quiz_id", [...new Set(rows.map((r) => r.quiz_id))]);
    for (const q of qs ?? []) totals.set(q.quiz_id, (totals.get(q.quiz_id) ?? 0) + 1);
  }

  const items: PhysicsCardItem[] = rows.map((r) => {
    const dueAt = r.due_at ? new Date(r.due_at) : null;
    const mine = (subs ?? []).filter((s) => s.assignment_id === r.id);
    const total = totals.get(r.quiz_id) ?? 0;
    const prog = computePhysicsProgress(mine, total, dueAt ?? now, now);
    return {
      assignmentId: r.id,
      quizId: r.quiz_id,
      title: r.title,
      dueAt,
      total,
      bestCorrect: prog.bestCorrect,
      attempted: prog.attempted,
      done: prog.done,
      overdue: dueAt !== null && prog.overdue,
      attemptsUsed: mine.length,
      maxAttempts: r.max_attempts ?? null,
    };
  });
  items.sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.dueAt?.getTime() ?? Number.POSITIVE_INFINITY) -
        (b.dueAt?.getTime() ?? Number.POSITIVE_INFINITY),
  );

  const { start, end } = weekRange(now);
  const inWeek = items.filter((i) => i.dueAt !== null && i.dueAt >= start && i.dueAt <= end);
  const week = { done: inWeek.filter((i) => i.done).length, total: inWeek.length };

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-[32px] leading-tight font-bold">
          Học Lý — Chào {profile.display_name}!
        </h1>
        <p className="text-lg font-medium">
          Tuần này đã xong {week.done}/{week.total} bài Lý
        </p>
        <ProgressBar done={week.done} total={week.total} />
      </section>

      {items.length === 0 ? (
        <p className="rounded-3xl border bg-card p-8 text-center text-lg">
          Chưa có bài tập Vật lý mới. Em nghỉ ngơi nhé!
        </p>
      ) : (
        <FadeUpList className="space-y-4" hover>
          {items.map((item) => {
            const outOfAttempts =
              item.maxAttempts !== null && item.attemptsUsed >= item.maxAttempts;
            const actionLabel =
              item.done || outOfAttempts
                ? "Xem lại"
                : item.attempted
                  ? "Làm tiếp"
                  : "Bắt đầu";

            return (
              <div
                key={item.assignmentId}
                className="flex flex-wrap items-center gap-4 rounded-3xl border bg-card p-5 shadow-sm"
              >
                {statusIcon(item)}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold">{item.title}</h2>
                    {item.overdue ? (
                      <Badge className="bg-orange-100 px-3 py-1 text-sm text-orange-700">
                        Quá hạn
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-base text-muted-foreground">
                    {item.dueAt ? formatDue(item.dueAt) : "Không có hạn"} · {item.total} câu
                    {item.maxAttempts !== null
                      ? ` · Đã làm ${item.attemptsUsed}/${item.maxAttempts} lượt`
                      : ""}
                  </p>
                  <Stars total={item.total} filled={item.bestCorrect} />
                </div>
                <Button
                  asChild
                  size="lg"
                  variant={item.done || outOfAttempts ? "outline" : "default"}
                  className="rounded-full px-6 text-base"
                >
                  <Link href={`/ly/${item.assignmentId}`}>{actionLabel}</Link>
                </Button>
              </div>
            );
          })}
        </FadeUpList>
      )}
    </div>
  );
}
