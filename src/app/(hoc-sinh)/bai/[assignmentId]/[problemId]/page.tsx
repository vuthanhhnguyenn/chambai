import { notFound } from "next/navigation";
import { z } from "zod";
import { Markdown } from "@/components/Markdown";
import { requireStudent } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import { Workspace, type WorkspaceProblem } from "./Workspace";

export const dynamic = "force-dynamic";

export default async function ProblemPage({
  params,
}: {
  params: Promise<{ assignmentId: string; problemId: string }>;
}) {
  await requireStudent();
  const { assignmentId, problemId } = await params;
  if (!z.uuid().safeParse(assignmentId).success || !z.uuid().safeParse(problemId).success) notFound();

  const supabase = await createServerSupabase();
  // RLS: chỉ thấy khi bài được giao cho học sinh này.
  const { data: link } = await supabase
    .from("assignment_problems")
    .select("assignment_id, problems(id, title, statement_md, sample_tests, languages)")
    .eq("assignment_id", assignmentId)
    .eq("problem_id", problemId)
    .maybeSingle<{ assignment_id: string; problems: (WorkspaceProblem & { statement_md: string }) | null }>();
  if (!link?.problems) notFound();

  const { statement_md, ...problem } = link.problems;
  return (
    <Workspace
      assignmentId={assignmentId}
      problem={problem}
      statement={<Markdown>{statement_md}</Markdown>}
    />
  );
}
