"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveAssignmentAction } from "./actions";

/** "2026-12-01T18:00" (giờ Việt Nam, UTC+7) -> ISO. Giữ trong file client để không kéo code server vào. */
function vnLocalToIso(local: string): string {
  return new Date(`${local}:00+07:00`).toISOString();
}

export function AssignmentForm({
  assignmentId,
  initial,
  problems,
  students,
}: {
  assignmentId: string | null;
  initial: { title: string; dueLocal: string; problemIds: string[]; studentIds: string[] } | null;
  problems: { id: string; title: string }[];
  students: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(initial?.title ?? "BTVN buổi ");
  const [dueLocal, setDueLocal] = useState(initial?.dueLocal ?? "");
  const [problemIds, setProblemIds] = useState<string[]>(initial?.problemIds ?? []);
  const [studentIds, setStudentIds] = useState<string[]>(initial?.studentIds ?? []);

  const titleOf = (id: string) => problems.find((p) => p.id === id)?.title ?? id;

  function toggleProblem(id: string, on: boolean) {
    setProblemIds((cur) => (on ? [...cur, id] : cur.filter((x) => x !== id)));
  }
  function move(i: number, d: -1 | 1) {
    setProblemIds((cur) => {
      const j = i + d;
      if (j < 0 || j >= cur.length) return cur;
      const next = [...cur];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  function toggleStudent(id: string, on: boolean) {
    setStudentIds((cur) => (on ? [...cur, id] : cur.filter((x) => x !== id)));
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!dueLocal) {
      toast.error("Chọn hạn nộp.");
      return;
    }
    startTransition(async () => {
      const r = await saveAssignmentAction(assignmentId, {
        title,
        dueAt: vnLocalToIso(dueLocal),
        problemIds,
        studentIds,
      });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success("Đã lưu bài giao");
      router.push("/admin/giao-bai");
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="title">Tiêu đề</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="due">Hạn nộp (giờ Việt Nam)</Label>
          <Input id="due" type="datetime-local" value={dueLocal} onChange={(e) => setDueLocal(e.target.value)} required />
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="font-bold">Chọn bài</h2>
        {problems.map((p) => (
          <label key={p.id} className="flex items-center gap-2">
            <Checkbox checked={problemIds.includes(p.id)} onCheckedChange={(v) => toggleProblem(p.id, v === true)} />
            {p.title}
          </label>
        ))}
        {problemIds.length > 0 ? (
          <ol className="space-y-1 rounded-xl border bg-card p-3" aria-label="Thứ tự bài">
            {problemIds.map((id, i) => (
              <li key={id} className="flex items-center gap-2">
                <span className="w-6 text-muted-foreground">{i + 1}.</span>
                <span className="flex-1">{titleOf(id)}</span>
                <Button type="button" variant="outline" size="icon-sm" aria-label="Lên" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUpIcon />
                </Button>
                <Button type="button" variant="outline" size="icon-sm" aria-label="Xuống" disabled={i === problemIds.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDownIcon />
                </Button>
              </li>
            ))}
          </ol>
        ) : null}
      </div>

      <div className="space-y-2">
        <h2 className="font-bold">Chọn học sinh</h2>
        {students.map((s) => (
          <label key={s.id} className="flex items-center gap-2">
            <Checkbox checked={studentIds.includes(s.id)} onCheckedChange={(v) => toggleStudent(s.id, v === true)} />
            {s.name}
          </label>
        ))}
      </div>

      <Button type="submit" disabled={pending}>
        Lưu bài giao
      </Button>
    </form>
  );
}
