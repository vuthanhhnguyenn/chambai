"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type PhysicsSubmissionView = {
  id: string;
  time: string;
  correctCount: number;
  totalCount: number;
  late: boolean;
  answers: Record<string, string>;
  results: Record<string, boolean>;
};

export type PhysicsTrackingRow = {
  studentId: string;
  name: string;
  username: string;
  bestCorrect: number;
  total: number;
  state: "done" | "partial" | "none";
  late: boolean;
  submissions: PhysicsSubmissionView[];
  summary: string;
};

const CELL_CLASS = {
  done: "bg-emerald-100 text-emerald-900",
  partial: "bg-amber-100 text-amber-900",
  none: "bg-muted text-muted-foreground",
} as const;

export function PhysicsTrackingGrid({
  questions,
  rows,
}: {
  questions: { id: string; ord: number; kind: string; correctAnswer: string }[];
  rows: PhysicsTrackingRow[];
}) {
  const [openRow, setOpenRow] = useState<PhysicsTrackingRow | null>(null);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Đã sao chép");
    } catch {
      toast.error("Không sao chép được.");
    }
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Học sinh</TableHead>
            <TableHead>Số câu đúng (tốt nhất)</TableHead>
            <TableHead>Số lần nộp</TableHead>
            <TableHead>Báo cáo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.studentId}>
              <TableCell className="font-medium">
                {r.name} <span className="font-mono text-xs text-muted-foreground">{r.username}</span>
              </TableCell>
              <TableCell>
                <button
                  type="button"
                  onClick={() => setOpenRow(r)}
                  className={cn(
                    "relative inline-flex min-w-20 items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-medium",
                    CELL_CLASS[r.state],
                  )}
                >
                  {r.bestCorrect}/{r.total} câu
                  {r.late ? (
                    <span className="size-2 rounded-full bg-orange-500" title="Nộp muộn" aria-label="Nộp muộn" />
                  ) : null}
                </button>
              </TableCell>
              <TableCell>{r.submissions.length} lần</TableCell>
              <TableCell className="max-w-md">
                <div className="flex items-start gap-2">
                  <span className="text-sm">{r.summary}</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => copy(r.summary)}>
                    Sao chép
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={openRow !== null} onOpenChange={(o) => !o && setOpenRow(null)}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openRow?.name} — Chi tiết các lần nộp</DialogTitle>
          </DialogHeader>
          {openRow && openRow.submissions.length === 0 ? (
            <p className="text-muted-foreground">Học sinh chưa nộp lần nào.</p>
          ) : null}
          <div className="space-y-4">
            {openRow?.submissions.map((s, idx) => (
              <div key={s.id} className="space-y-2 rounded-xl border p-3">
                <div className="flex items-center gap-3 text-sm">
                  <span className="font-semibold">Lần {openRow.submissions.length - idx}</span>
                  <span className="text-muted-foreground">{s.time}</span>
                  <span className="font-bold text-primary">
                    {s.correctCount}/{s.totalCount} câu đúng
                  </span>
                  {s.late ? <span className="text-xs text-orange-600">Nộp muộn</span> : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {questions.map((q) => {
                    const ok = s.results[q.id] === true;
                    const ans = s.answers[q.id] ?? "";
                    return (
                      <span
                        key={q.id}
                        title={`Câu ${q.ord}: em chọn/điền "${ans || "(trống)"}", đáp án đúng "${q.correctAnswer}"`}
                        className={cn(
                          "rounded-md px-2 py-1 text-xs font-medium",
                          ok ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900",
                        )}
                      >
                        C{q.ord}: {ans || "—"}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
