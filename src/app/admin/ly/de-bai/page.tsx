import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireTeacher } from "@/lib/auth";
import { listPhysicsQuizzes } from "@/lib/admin/physics";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PhysicsQuizzesPage() {
  await requireTeacher();
  const items = await listPhysicsQuizzes();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Đề Vật lý</h1>
        <Button asChild>
          <Link href="/admin/ly/de-bai/moi">Tạo đề Lý mới</Link>
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">
          Chưa có đề Vật lý nào. Bấm &quot;Tạo đề Lý mới&quot; để bắt đầu.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tiêu đề</TableHead>
              <TableHead>Số câu</TableHead>
              <TableHead>Cập nhật</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((q) => (
              <TableRow key={q.id}>
                <TableCell className="font-medium">{q.title}</TableCell>
                <TableCell>{q.questionCount} câu</TableCell>
                <TableCell>{formatDateTime(new Date(q.updated_at))}</TableCell>
                <TableCell className="text-right">
                  <Link href={`/admin/ly/de-bai/${q.id}`} className="text-primary hover:underline">
                    Sửa
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
