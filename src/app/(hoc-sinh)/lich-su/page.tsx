import Link from "next/link";
import { Stars } from "@/components/Stars";
import { requireStudent } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type InfoRow = {
  id: string;
  created_at: string;
  status: string;
  passed_count: number;
  total_count: number;
  problems: { title: string } | null;
};

type PhysicsRow = {
  id: string;
  assignment_id: string;
  created_at: string;
  correct_count: number;
  total_count: number;
  physics_assignments: { title: string } | null;
};

const STATUS_LABEL: Record<string, string> = {
  queued: "Đang chờ chấm",
  judging: "Đang chờ chấm",
  compile_error: "Lỗi biên dịch",
  system_error: "Lỗi hệ thống, sẽ chấm lại",
};

export default async function HistoryPage() {
  const profile = await requireStudent();
  const supabase = await createServerSupabase();

  const [{ data: infoData }, { data: physicsData }] = await Promise.all([
    supabase
      .from("submissions")
      .select("id, created_at, status, passed_count, total_count, problems(title)")
      .eq("student_id", profile.id)
      .neq("status", "superseded")
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<InfoRow[]>(),
    supabase
      .from("physics_submissions")
      .select("id, assignment_id, created_at, correct_count, total_count, physics_assignments(title)")
      .eq("student_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<PhysicsRow[]>(),
  ]);

  const infoRows = infoData ?? [];
  const physicsRows = physicsData ?? [];

  return (
    <div className="space-y-8">
      <h1 className="text-[32px] leading-tight font-bold">Lịch sử nộp bài</h1>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-primary">Vật lý</h2>
        {physicsRows.length === 0 ? (
          <p className="rounded-3xl border bg-card p-6 text-center text-base text-muted-foreground">
            Em chưa nộp bài Vật lý nào.
          </p>
        ) : (
          <ul className="space-y-3">
            {physicsRows.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/ly/${r.assignment_id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-3xl border bg-card p-4 shadow-sm transition-colors hover:border-primary"
                >
                  <span className="min-w-0 flex-1 text-lg font-bold">
                    {r.physics_assignments?.title ?? "Bài đã xóa"}
                  </span>
                  <span className="text-base text-muted-foreground">
                    {formatDateTime(new Date(r.created_at))}
                  </span>
                  <Stars total={r.total_count} filled={r.correct_count} />
                  <span className="text-base font-medium text-primary">
                    {r.correct_count}/{r.total_count} câu
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-primary">Tin học</h2>
        {infoRows.length === 0 ? (
          <p className="rounded-3xl border bg-card p-6 text-center text-base text-muted-foreground">
            Em chưa nộp bài Tin học nào.
          </p>
        ) : (
          <ul className="space-y-3">
            {infoRows.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/lich-su/${r.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-3xl border bg-card p-4 shadow-sm transition-colors hover:border-primary"
                >
                  <span className="min-w-0 flex-1 text-lg font-bold">
                    {r.problems?.title ?? "Bài đã xóa"}
                  </span>
                  <span className="text-base text-muted-foreground">
                    {formatDateTime(new Date(r.created_at))}
                  </span>
                  {r.status === "done" ? (
                    <Stars total={r.total_count} filled={r.passed_count} />
                  ) : (
                    <span className="text-base font-medium">{STATUS_LABEL[r.status]}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
