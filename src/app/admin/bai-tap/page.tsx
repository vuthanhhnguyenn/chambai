import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireTeacher } from "@/lib/auth";
import { listProblems } from "@/lib/admin/problems";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const LANG_LABEL: Record<string, string> = { cpp: "C++", python: "Python" };

export default async function ProblemsPage() {
  await requireTeacher();
  const problems = await listProblems();
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Bài tập</h1>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/admin/bai-tap/nhap">Nhập từ file</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/bai-tap/moi">Tạo bài mới</Link>
          </Button>
        </div>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tiêu đề</TableHead>
            <TableHead>Số test</TableHead>
            <TableHead>Ngôn ngữ</TableHead>
            <TableHead>Sửa lần cuối</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {problems.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <Link href={`/admin/bai-tap/${p.id}`} className="font-medium text-primary hover:underline">
                  {p.title}
                </Link>
              </TableCell>
              <TableCell>{p.testCount}</TableCell>
              <TableCell>{p.languages.map((l) => LANG_LABEL[l] ?? l).join(", ")}</TableCell>
              <TableCell>{formatDateTime(new Date(p.updated_at))}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
