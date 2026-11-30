import { notFound } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { getProblemForEdit } from "@/lib/admin/problems";
import { ProblemForm } from "../ProblemForm";
import { ReferenceCheck } from "../ReferenceCheck";

export const dynamic = "force-dynamic";

export default async function EditProblemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const problem = await getProblemForEdit(id);
  if (!problem) notFound();
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Sửa bài</h1>
        <ReferenceCheck problemId={id} languages={problem.languages} testCount={problem.tests.length} />
      </div>
      <ProblemForm problemId={id} initial={problem} />
    </div>
  );
}
