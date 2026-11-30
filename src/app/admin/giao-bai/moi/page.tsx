import { requireTeacher } from "@/lib/auth";
import { listStudents } from "@/lib/admin/students";
import { listProblems } from "@/lib/admin/problems";
import { AssignmentForm } from "../AssignmentForm";

export const dynamic = "force-dynamic";

export default async function NewAssignmentPage() {
  await requireTeacher();
  const [problems, students] = await Promise.all([listProblems(), listStudents({ onlyActive: true })]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Giao bài mới</h1>
      <AssignmentForm
        assignmentId={null}
        initial={null}
        problems={problems.map((p) => ({ id: p.id, title: p.title }))}
        students={students.map((s) => ({ id: s.id, name: `${s.display_name} (${s.username})` }))}
      />
    </div>
  );
}
