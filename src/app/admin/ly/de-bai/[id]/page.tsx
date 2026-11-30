import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { getPhysicsQuizForEdit } from "@/lib/admin/physics";
import { PhysicsQuizForm } from "../PhysicsQuizForm";

export const dynamic = "force-dynamic";

export default async function EditPhysicsQuizPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const initial = await getPhysicsQuizForEdit(id);
  if (!initial) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/ly/de-bai" className="text-primary hover:underline">
          Quay lại danh sách đề Lý
        </Link>
        <h1 className="text-2xl font-bold">Sửa đề Vật lý</h1>
      </div>
      <PhysicsQuizForm quizId={id} initial={initial} />
    </div>
  );
}
