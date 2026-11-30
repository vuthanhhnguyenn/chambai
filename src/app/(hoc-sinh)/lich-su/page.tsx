import Link from "next/link";
import { Stars } from "@/components/Stars";
import { requireStudent } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  created_at: string;
  status: string;
  passed_count: number;
  total_count: number;
  problems: { title: string } | null;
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
  const { data } = await supabase
    .from("submissions")
    .select("id, created_at, status, passed_count, total_count, problems(title)")
    .eq("student_id", profile.id)
    .neq("status", "superseded")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Row[]>();
  const rows = data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-[32px] leading-tight font-bold">Lịch sử nộp bài</h1>
      {rows.length === 0 ? (
        <p className="rounded-3xl border bg-card p-8 text-center">Em chưa nộp bài nào.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/lich-su/${r.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-3xl border bg-card p-4 shadow-sm transition-colors hover:border-primary"
              >
                <span className="min-w-0 flex-1 text-lg font-bold">{r.problems?.title ?? "Bài đã xóa"}</span>
                <span className="text-base text-muted-foreground">{formatDateTime(new Date(r.created_at))}</span>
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
    </div>
  );
}
