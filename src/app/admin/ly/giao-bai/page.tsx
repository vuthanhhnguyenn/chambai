import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireTeacher } from "@/lib/auth";
import { listPhysicsAssignments } from "@/lib/admin/physics";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PhysicsAssignmentsPage() {
  await requireTeacher();
  const items = await listPhysicsAssignments();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Giao bài Vật lý</h1>
        <Button asChild>
          <Link href="/admin/ly/giao-bai/moi">Giao bài Lý mới</Link>
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">
          Chưa giao bài Vật lý nào.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tiêu đề</TableHead>
              <TableHead>Đề Lý</TableHead>
              <TableHead>Hạn nộp</TableHead>
              <TableHead>Số lượt làm</TableHead>
              <TableHead>Số học sinh</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-medium">{a.title}</TableCell>
                <TableCell>{a.quizTitle}</TableCell>
                <TableCell>{a.due_at ? formatDateTime(new Date(a.due_at)) : ""}</TableCell>
                <TableCell>{a.max_attempts ? `${a.max_attempts} lần` : "Không giới hạn"}</TableCell>
                <TableCell>{a.studentCount}</TableCell>
                <TableCell className="space-x-4 text-right">
                  <Link href={`/admin/ly/theo-doi/${a.id}`} className="text-primary hover:underline">
                    Theo dõi
                  </Link>
                  <Link href={`/admin/ly/giao-bai/${a.id}`} className="text-primary hover:underline">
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
