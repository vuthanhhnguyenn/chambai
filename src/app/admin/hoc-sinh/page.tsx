import { requireTeacher } from "@/lib/auth";
import { listStudents } from "@/lib/admin/students";
import { StudentsPanel } from "./StudentsPanel";

export const dynamic = "force-dynamic";

export default async function StudentsPage() {
  await requireTeacher();
  const students = await listStudents();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Học sinh</h1>
      <StudentsPanel students={students} />
    </div>
  );
}
