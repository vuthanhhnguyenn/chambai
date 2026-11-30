import { notFound } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { getAssignmentForEdit, isoToVnLocal } from "@/lib/admin/assignments";
import { listProblems } from "@/lib/admin/problems";
import { listStudents } from "@/lib/admin/students";
import { AssignmentForm } from "../AssignmentForm";

export const dynamic = "force-dynamic";

export default async function EditAssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const initial = await getAssignmentForEdit(id);
  if (!initial) notFound();
  const [problems, students] = await Promise.all([listProblems(), listStudents()]);
  // Chỉ học sinh đang hoạt động, trừ những em đã được giao (để không âm thầm bỏ khi lưu).
  const visible = students.filter((s) => s.is_active || initial.studentIds.includes(s.id));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Sửa bài giao</h1>
      <AssignmentForm
        assignmentId={id}
        initial={{ title: initial.title, dueLocal: isoToVnLocal(initial.dueAt), problemIds: initial.problemIds, studentIds: initial.studentIds }}
        problems={problems.map((p) => ({ id: p.id, title: p.title }))}
        students={visible.map((s) => ({ id: s.id, name: `${s.display_name} (${s.username})` }))}
      />
    </div>
  );
}
