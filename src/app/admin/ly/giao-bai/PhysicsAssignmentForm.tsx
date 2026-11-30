"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { REVEAL_MODES, REVEAL_MODE_LABELS, type RevealMode } from "@/lib/physics/grade";
import { savePhysicsAssignmentAction } from "../actions";

function vnLocalToIso(local: string): string {
  return new Date(`${local}:00+07:00`).toISOString();
}

export function PhysicsAssignmentForm({
  assignmentId,
  initial,
  quizzes,
  students,
}: {
  assignmentId: string | null;
  initial: { title: string; quizId: string; dueLocal: string; maxAttempts: number | null; revealMode: RevealMode; studentIds: string[] } | null;
  quizzes: { id: string; title: string; questionCount: number }[];
  students: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(initial?.title ?? "BTVN Lý ");
  const [quizId, setQuizId] = useState(initial?.quizId ?? quizzes[0]?.id ?? "");
  const [dueLocal, setDueLocal] = useState(initial?.dueLocal ?? "");
  const [maxAttemptsStr, setMaxAttemptsStr] = useState(
    initial?.maxAttempts != null ? String(initial.maxAttempts) : "",
  );
  const [revealMode, setRevealMode] = useState<RevealMode>(initial?.revealMode ?? "after_attempts");
  const [studentIds, setStudentIds] = useState<string[]>(initial?.studentIds ?? []);

  function toggleStudent(id: string, on: boolean) {
    setStudentIds((cur) => (on ? [...cur, id] : cur.filter((x) => x !== id)));
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!quizId) {
      toast.error("Chọn đề Vật lý.");
      return;
    }
    if (!dueLocal) {
      toast.error("Chọn hạn nộp.");
      return;
    }
    if (studentIds.length === 0) {
      toast.error("Chọn ít nhất 1 học sinh.");
      return;
    }
    const parsedMax = maxAttemptsStr.trim() ? Number(maxAttemptsStr.trim()) : null;
    if (parsedMax !== null && (!Number.isInteger(parsedMax) || parsedMax < 1)) {
      toast.error("Số lần làm tối đa phải là số nguyên >= 1 hoặc để trống.");
      return;
    }
    startTransition(async () => {
      const res = await savePhysicsAssignmentAction(assignmentId, {
        title,
        quizId,
        dueAt: vnLocalToIso(dueLocal),
        maxAttempts: parsedMax,
        revealMode,
        studentIds,
      });
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã lưu giao bài Vật lý.");
      router.push("/admin/ly/giao-bai");
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="max-w-2xl space-y-6">
      <div className="space-y-2">
        <Label htmlFor="pa-title">Tiêu đề bài giao</Label>
        <Input id="pa-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
      </div>

      <div className="space-y-2">
        <Label htmlFor="pa-quiz">Chọn đề Vật lý</Label>
        <select
          id="pa-quiz"
          value={quizId}
          onChange={(e) => setQuizId(e.target.value)}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          required
        >
          {quizzes.length === 0 ? <option value="">Chưa có đề nào</option> : null}
          {quizzes.map((q) => (
            <option key={q.id} value={q.id}>
              {q.title} ({q.questionCount} câu)
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="pa-due">Hạn nộp (giờ Việt Nam)</Label>
        <Input
          id="pa-due"
          type="datetime-local"
          value={dueLocal}
          onChange={(e) => setDueLocal(e.target.value)}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="pa-attempts">Số lần làm tối đa (để trống = không giới hạn)</Label>
        <Input
          id="pa-attempts"
          type="number"
          min={1}
          step={1}
          value={maxAttemptsStr}
          onChange={(e) => setMaxAttemptsStr(e.target.value)}
          placeholder="Không giới hạn (ví dụ: 1 hoặc 3)"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="pa-reveal">Khi nào học sinh thấy đáp án và lời giải</Label>
        <select
          id="pa-reveal"
          value={revealMode}
          onChange={(e) => setRevealMode(e.target.value as RevealMode)}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {REVEAL_MODES.map((m) => (
            <option key={m} value={m}>
              {REVEAL_MODE_LABELS[m]}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Giao cho học sinh ({studentIds.length}/{students.length})</Label>
          <div className="space-x-2 text-sm">
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => setStudentIds(students.map((s) => s.id))}
            >
              Chọn tất cả
            </button>
            <button
              type="button"
              className="text-muted-foreground hover:underline"
              onClick={() => setStudentIds([])}
            >
              Bỏ chọn
            </button>
          </div>
        </div>
        <div className="grid max-h-64 gap-2 overflow-y-auto rounded-xl border bg-card p-3 sm:grid-cols-2">
          {students.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={studentIds.includes(s.id)}
                onCheckedChange={(v) => toggleStudent(s.id, v === true)}
              />
              <span>{s.name}</span>
            </label>
          ))}
        </div>
      </div>

      <Button type="submit" disabled={pending || quizzes.length === 0}>
        {pending ? "Đang lưu..." : "Lưu giao bài"}
      </Button>
    </form>
  );
}
