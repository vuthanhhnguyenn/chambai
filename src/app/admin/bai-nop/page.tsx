import Link from "next/link";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listProblems } from "@/lib/admin/problems";
import { listStudents } from "@/lib/admin/students";
import { requireTeacher } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { isLate } from "@/lib/summary";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const LANG_LABEL: Record<string, string> = { cpp: "C++", python: "Python" };
const STATUS_LABEL: Record<string, string> = {
  compile_error: "Lỗi biên dịch",
  queued: "Đang chờ chấm",
  judging: "Đang chấm",
  system_error: "Lỗi hệ thống",
};
const RESULTS = [
  { id: "pass", label: "Đúng hết" },
  { id: "partial", label: "Chưa đúng hết" },
  { id: "compile_error", label: "Lỗi biên dịch" },
  { id: "waiting", label: "Chưa chấm xong" },
];
const SELECT_CLASS = "h-9 max-w-64 rounded-lg border bg-card px-3 text-sm";

type Row = {
  id: string;
  language: string;
  status: string;
  passed_count: number;
  total_count: number;
  all_passed: boolean;
  created_at: string;
  profiles: { display_name: string; username: string } | null;
  problems: { title: string } | null;
  assignments: { title: string; due_at: string | null } | null;
};

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const uuidOrEmpty = (v: string) => (z.uuid().safeParse(v).success ? v : "");

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireTeacher();
  const sp = await searchParams;
  const student = uuidOrEmpty(one(sp.hs));
  const problem = uuidOrEmpty(one(sp.bai));
  const result = RESULTS.some((r) => r.id === one(sp.kq)) ? one(sp.kq) : "";
  const page = Math.min(1000, Math.max(1, Number.parseInt(one(sp.trang), 10) || 1));

  // Bỏ các lần giáo viên chạy lời giải mẫu (không thuộc bài giao) và lần nộp đã bị thay thế.
  let q = createAdminSupabase()
    .from("submissions")
    .select(
      "id, language, status, passed_count, total_count, all_passed, created_at, profiles(display_name, username), problems(title), assignments(title, due_at)",
    )
    .not("assignment_id", "is", null)
    .neq("status", "superseded");
  if (student) q = q.eq("student_id", student);
  if (problem) q = q.eq("problem_id", problem);
  if (result === "pass") q = q.eq("all_passed", true);
  if (result === "partial") q = q.eq("status", "done").eq("all_passed", false);
  if (result === "compile_error") q = q.eq("status", "compile_error");
  if (result === "waiting") q = q.in("status", ["queued", "judging", "system_error"]);

  const from = (page - 1) * PAGE_SIZE;
  // Lấy dư 1 dòng để biết còn trang sau không.
  const [{ data, error }, problems, students] = await Promise.all([
    q.order("created_at", { ascending: false }).range(from, from + PAGE_SIZE).returns<Row[]>(),
    listProblems(),
    listStudents(),
  ]);
  if (error) throw new Error(`list submissions failed: ${error.message}`);
  const rows = (data ?? []).slice(0, PAGE_SIZE);
  const hasNext = (data ?? []).length > PAGE_SIZE;

  const pageHref = (n: number) => {
    const p = new URLSearchParams();
    if (student) p.set("hs", student);
    if (problem) p.set("bai", problem);
    if (result) p.set("kq", result);
    if (n > 1) p.set("trang", String(n));
    return `/admin/bai-nop?${p}`;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Bài nộp</h1>
      <form key={pageHref(1)} className="flex flex-wrap items-center gap-3">
        <select name="hs" aria-label="Học sinh" defaultValue={student} className={SELECT_CLASS}>
          <option value="">Mọi học sinh</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.display_name} ({s.username})
            </option>
          ))}
        </select>
        <select name="bai" aria-label="Bài" defaultValue={problem} className={SELECT_CLASS}>
          <option value="">Mọi bài</option>
          {problems.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
        <select name="kq" aria-label="Kết quả" defaultValue={result} className={SELECT_CLASS}>
          <option value="">Mọi kết quả</option>
          {RESULTS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Lọc
        </Button>
        {student || problem || result ? (
          <Link href="/admin/bai-nop" className="text-sm text-primary hover:underline">
            Bỏ lọc
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground">Không có bài nộp nào.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Lúc nộp</TableHead>
              <TableHead>Học sinh</TableHead>
              <TableHead>Bài</TableHead>
              <TableHead>Bài giao</TableHead>
              <TableHead>Ngôn ngữ</TableHead>
              <TableHead>Kết quả</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  {formatDateTime(new Date(r.created_at))}
                  {isLate(r.created_at, r.assignments?.due_at ?? null) ? (
                    <span className="ml-2 text-xs text-orange-700">Nộp muộn</span>
                  ) : null}
                </TableCell>
                <TableCell>{r.profiles?.display_name ?? "?"}</TableCell>
                <TableCell className="font-medium">{r.problems?.title ?? "?"}</TableCell>
                <TableCell>{r.assignments?.title ?? ""}</TableCell>
                <TableCell>{LANG_LABEL[r.language] ?? r.language}</TableCell>
                <TableCell className={r.all_passed ? "font-medium text-emerald-700" : undefined}>
                  {r.status === "done" ? `${r.passed_count}/${r.total_count}` : (STATUS_LABEL[r.status] ?? r.status)}
                </TableCell>
                <TableCell className="text-right">
                  <Link href={`/admin/bai-nop/${r.id}`} prefetch={false} className="text-primary hover:underline">
                    Xem bài làm
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {page > 1 || hasNext ? (
        <div className="flex items-center gap-4 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="text-primary hover:underline">
              Trang trước
            </Link>
          ) : null}
          <span>Trang {page}</span>
          {hasNext ? (
            <Link href={pageHref(page + 1)} className="text-primary hover:underline">
              Trang sau
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
