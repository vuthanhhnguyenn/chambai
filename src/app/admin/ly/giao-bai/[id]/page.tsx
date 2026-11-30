import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { isoToVnLocal } from "@/lib/admin/assignments";
import { getPhysicsAssignmentForEdit, listPhysicsQuizzes } from "@/lib/admin/physics";
import { listStudents } from "@/lib/admin/students";
import { PhysicsAssignmentForm } from "../PhysicsAssignmentForm";

export const dynamic = "force-dynamic";

export default async function EditPhysicsAssignmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireTeacher();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [assignment, quizzes, students] = await Promise.all([
    getPhysicsAssignmentForEdit(id),
    listPhysicsQuizzes(),
    listStudents(),
  ]);
  if (!assignment) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/ly/giao-bai" className="text-primary hover:underline">
          Quay lại giao bài Lý
        </Link>
        <h1 className="text-2xl font-bold">Sửa giao bài Vật lý</h1>
      </div>
      <PhysicsAssignmentForm
        assignmentId={id}
        initial={{
          title: assignment.title,
          quizId: assignment.quizId,
          dueLocal: isoToVnLocal(assignment.dueAt),
          maxAttempts: assignment.maxAttempts ?? null,
          revealMode: assignment.revealMode,
          studentIds: assignment.studentIds,
        }}
        quizzes={quizzes.map((q) => ({ id: q.id, title: q.title, questionCount: q.questionCount }))}
        students={students.filter((s) => s.is_active).map((s) => ({ id: s.id, name: s.display_name }))}
      />
    </div>
  );
}
