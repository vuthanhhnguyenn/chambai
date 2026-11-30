import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CodeView } from "@/components/CodeView";
import { ResultPanel } from "@/components/ResultPanel";
import { Badge } from "@/components/ui/badge";
import { requireTeacher } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { loadGradeResult } from "@/lib/grading/grade-submission";
import { isLate } from "@/lib/summary";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { RejudgeButton } from "./RejudgeButton";

export const dynamic = "force-dynamic";

function Block({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="text-sm font-medium text-muted-foreground">{label}</div>
      <pre className="max-h-40 overflow-auto rounded-xl bg-muted p-2 font-mono text-sm whitespace-pre-wrap break-all">{text}</pre>
    </div>
  );
}

export default async function AdminSubmissionPage({ params }: { params: Promise<{ submissionId: string }> }) {
  await requireTeacher();
  const { submissionId } = await params;
  if (!z.uuid().safeParse(submissionId).success) notFound();

  const db = createAdminSupabase();
  const { data: sub } = await db
    .from("submissions")
    .select(
      "id, problem_id, assignment_id, language, source_code, status, passed_count, total_count, created_at, judged_at, profiles(display_name, username), problems(title, tests_updated_at), assignments(title, due_at)",
    )
    .eq("id", submissionId)
    .maybeSingle<{
      id: string;
      problem_id: string;
      assignment_id: string | null;
      language: "cpp" | "python";
      source_code: string;
      status: string;
      passed_count: number;
      total_count: number;
      created_at: string;
      judged_at: string | null;
      profiles: { display_name: string; username: string } | null;
      problems: { title: string; tests_updated_at: string } | null;
      assignments: { title: string; due_at: string | null } | null;
    }>();
  if (!sub) notFound();

  const [result, { data: tests }, { data: results }] = await Promise.all([
    loadGradeResult(sub.id, db),
    db.from("test_cases").select("id, ord, input, expected_output").eq("problem_id", sub.problem_id).order("ord"),
    db.from("submission_results").select("test_case_id, verdict, time_ms, actual_output").eq("submission_id", sub.id),
  ]);
  const byTest = new Map((results ?? []).map((r) => [r.test_case_id, r]));
  const late = isLate(sub.created_at, sub.assignments?.due_at ?? null);
  const stale = !!sub.judged_at && !!sub.problems && sub.judged_at < sub.problems.tests_updated_at;

  return (
    <div className="space-y-6">
      {sub.assignment_id ? (
        <Link href={`/admin/theo-doi/${sub.assignment_id}`} className="text-primary hover:underline">
          Quay lại theo dõi
        </Link>
      ) : null}
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">{sub.problems?.title ?? "Bài đã xóa"}</h1>
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <span>
            {sub.profiles?.display_name ?? "?"} ({sub.profiles?.username ?? "?"})
          </span>
          <span>{formatDateTime(new Date(sub.created_at))}</span>
          {late ? <Badge variant="destructive">Nộp muộn</Badge> : null}
          {stale ? <Badge variant="secondary">test đã sửa</Badge> : null}
        </p>
      </div>

      <RejudgeButton submissionId={sub.id} total={tests?.length ?? sub.total_count} />

      <div className="grid gap-6 lg:grid-cols-2">
        <CodeView code={sub.source_code} language={sub.language} />
        <ResultPanel result={result} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Chi tiết từng test</h2>
        {(tests ?? []).map((t) => {
          const r = byTest.get(t.id);
          return (
            <div key={t.id} className="space-y-2 rounded-xl border bg-card p-3">
              <div className="font-medium">
                Test {t.ord}: {r ? `${r.verdict}${r.time_ms != null ? ` (${r.time_ms} ms)` : ""}` : "chưa có kết quả"}
              </div>
              <div className="grid gap-2 md:grid-cols-3">
                <Block label="Input" text={t.input} />
                <Block label="Output mong muốn" text={t.expected_output} />
                {r?.actual_output != null ? <Block label="Output của học sinh" text={r.actual_output} /> : null}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
