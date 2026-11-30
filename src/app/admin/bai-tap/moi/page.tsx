import { requireTeacher } from "@/lib/auth";
import { ProblemForm } from "../ProblemForm";

export default async function NewProblemPage() {
  await requireTeacher();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Tạo bài mới</h1>
      <ProblemForm problemId={null} initial={null} />
    </div>
  );
}
