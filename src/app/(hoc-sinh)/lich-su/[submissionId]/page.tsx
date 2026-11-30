import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CodeView } from "@/components/CodeView";
import { ResultPanel } from "@/components/ResultPanel";
import { requireStudent } from "@/lib/auth";
import { loadGradeResult } from "@/lib/grading/grade-submission";
import { formatDateTime } from "@/lib/format";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SubmissionPage({
  params,
}: {
  params: Promise<{ submissionId: string }>;
}) {
  await requireStudent();
  const { submissionId } = await params;
  if (!z.uuid().safeParse(submissionId).success) notFound();

  // RLS: chỉ đọc được lần nộp của chính mình.
  const supabase = await createServerSupabase();
  const { data: sub } = await supabase
    .from("submissions")
    .select("id, language, source_code, created_at, problems(title)")
    .eq("id", submissionId)
    .maybeSingle<{
      id: string;
      language: "cpp" | "python";
      source_code: string;
      created_at: string;
      problems: { title: string } | null;
    }>();
  if (!sub) notFound();

  // Quyền xem đã kiểm tra ở trên; test_cases chỉ đọc được bằng service role, và TestView
  // chỉ mang input/output của test mẫu.
  const result = await loadGradeResult(sub.id, createAdminSupabase());

  return (
    <div className="space-y-6">
      <Link href="/lich-su" className="text-base text-primary underline-offset-4 hover:underline">
        Quay lại lịch sử
      </Link>
      <h1 className="text-[28px] leading-tight font-bold">
        {sub.problems?.title ?? "Bài đã xóa"}{" "}
        <span className="text-base font-normal text-muted-foreground">
          {formatDateTime(new Date(sub.created_at))}
        </span>
      </h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <CodeView code={sub.source_code} language={sub.language} />
        <ResultPanel result={result} />
      </div>
    </div>
  );
}
