import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { listPhysicsQuizzes } from "@/lib/admin/physics";
import { listStudents } from "@/lib/admin/students";
import { PhysicsAssignmentForm } from "../PhysicsAssignmentForm";

export const dynamic = "force-dynamic";

export default async function NewPhysicsAssignmentPage() {
  await requireTeacher();
  const [quizzes, students] = await Promise.all([listPhysicsQuizzes(), listStudents()]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/ly/giao-bai" className="text-primary hover:underline">
          Quay lại giao bài Lý
        </Link>
        <h1 className="text-2xl font-bold">Giao bài Vật lý mới</h1>
      </div>
      <PhysicsAssignmentForm
        assignmentId={null}
        initial={null}
        quizzes={quizzes.map((q) => ({ id: q.id, title: q.title, questionCount: q.questionCount }))}
        students={students.filter((s) => s.is_active).map((s) => ({ id: s.id, name: s.display_name }))}
      />
    </div>
  );
}
