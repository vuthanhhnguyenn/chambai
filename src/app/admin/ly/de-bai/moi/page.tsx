import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { PhysicsQuizForm } from "../PhysicsQuizForm";

export const dynamic = "force-dynamic";

export default async function NewPhysicsQuizPage() {
  await requireTeacher();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/ly/de-bai" className="text-primary hover:underline">
          Quay lại danh sách đề Lý
        </Link>
        <h1 className="text-2xl font-bold">Tạo đề Vật lý mới</h1>
      </div>
      <PhysicsQuizForm quizId={null} initial={null} />
    </div>
  );
}
