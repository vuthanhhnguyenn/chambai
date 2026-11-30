import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireTeacher } from "@/lib/auth";
import { listAssignments } from "@/lib/admin/assignments";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AssignmentsPage() {
  await requireTeacher();
  const items = await listAssignments();
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Giao bài</h1>
        <Button asChild>
          <Link href="/admin/giao-bai/moi">Giao bài mới</Link>
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tiêu đề</TableHead>
            <TableHead>Hạn</TableHead>
            <TableHead>Số bài</TableHead>
            <TableHead>Số học sinh</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((a) => (
            <TableRow key={a.id}>
              <TableCell className="font-medium">{a.title}</TableCell>
              <TableCell>{a.due_at ? formatDateTime(new Date(a.due_at)) : ""}</TableCell>
              <TableCell>{a.problemCount}</TableCell>
              <TableCell>{a.studentCount}</TableCell>
              <TableCell className="space-x-4 text-right">
                <Link href={`/admin/theo-doi/${a.id}`} className="text-primary hover:underline">
                  Theo dõi
                </Link>
                <Link href={`/admin/giao-bai/${a.id}`} className="text-primary hover:underline">
                  Sửa
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
