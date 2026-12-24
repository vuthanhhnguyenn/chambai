import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { listProblems } from "@/lib/admin/problems";
import { ImportPanel } from "./ImportPanel";

export const dynamic = "force-dynamic";

export default async function ImportProblemsPage() {
  await requireTeacher();
  const problems = await listProblems();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/bai-tap" className="text-primary hover:underline">
          Quay lại bài tập
        </Link>
        <h1 className="text-2xl font-bold">Nhập bài từ file</h1>
      </div>
      <ImportPanel existingTitles={problems.map((p) => p.title)} />
    </div>
  );
}
