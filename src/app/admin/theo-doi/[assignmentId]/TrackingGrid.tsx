"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type TrackingCell = {
  problemId: string;
  bestPassed: number;
  total: number;
  state: "done" | "partial" | "none";
  late: boolean;
  stale: boolean;
  submissions: { id: string; time: string; label: string; late: boolean }[];
};
export type TrackingRow = {
  studentId: string;
  name: string;
  username: string;
  cells: TrackingCell[];
  summary: string;
};

const CELL_CLASS = {
  done: "bg-emerald-100 text-emerald-900",
  partial: "bg-amber-100 text-amber-900",
  none: "bg-muted text-muted-foreground",
} as const;

export function TrackingGrid({ problems, rows }: { problems: { id: string; title: string }[]; rows: TrackingRow[] }) {
  const [open, setOpen] = useState<{ title: string; cell: TrackingCell } | null>(null);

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
            {problems.map((p) => (
              <TableHead key={p.id}>{p.title}</TableHead>
            ))}
            <TableHead>Báo cáo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.studentId}>
              <TableCell className="font-medium">
                {r.name} <span className="font-mono text-xs text-muted-foreground">{r.username}</span>
              </TableCell>
              {r.cells.map((c, i) => (
                <TableCell key={c.problemId}>
                  <button
                    type="button"
                    data-state={c.state}
                    onClick={() => setOpen({ title: `${r.name}: ${problems[i].title}`, cell: c })}
                    className={cn("relative flex min-w-16 items-center justify-center gap-1 rounded-lg px-3 py-2 font-medium", CELL_CLASS[c.state])}
                  >
                    {c.bestPassed}/{c.total}
                    {c.late ? <span className="size-2 rounded-full bg-orange-500" title="Nộp muộn" aria-label="Nộp muộn" /> : null}
                    {c.stale ? <span className="ml-1 text-[10px] font-normal">test đã sửa</span> : null}
                  </button>
                </TableCell>
              ))}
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

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{open?.title}</DialogTitle>
          </DialogHeader>
          {open && open.cell.submissions.length === 0 ? <p className="text-muted-foreground">Chưa nộp lần nào.</p> : null}
          <ul className="space-y-2">
            {open?.cell.submissions.map((s) => (
              <li key={s.id} className="flex items-center gap-3">
                <span>{s.time}</span>
                <span className="font-medium">{s.label}</span>
                {s.late ? <span className="text-xs text-orange-600">Nộp muộn</span> : null}
                <Link href={`/admin/bai-nop/${s.id}`} className="ml-auto text-primary hover:underline">
                  Xem
                </Link>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
