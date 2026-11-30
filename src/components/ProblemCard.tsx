import Link from "next/link";
import { CheckCircle2Icon, FlameIcon, RocketIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Stars } from "@/components/Stars";
import { formatDue } from "@/lib/format";
import type { ProblemProgress } from "@/lib/progress";

export function ProblemCard({ item }: { item: ProblemProgress }) {
  const icon = item.done ? (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent/25 text-accent-foreground">
      <CheckCircle2Icon className="size-8 text-emerald-600" />
    </span>
  ) : item.attempted ? (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-orange-100">
      <FlameIcon className="size-8 text-orange-500" />
    </span>
  ) : (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/10">
      <RocketIcon className="size-8 text-primary" />
    </span>
  );

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-3xl border bg-card p-5 shadow-sm">
      {icon}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xl font-bold">{item.title}</h3>
          {item.overdue ? (
            <Badge className="bg-orange-100 px-3 py-1 text-sm text-orange-700">Quá hạn</Badge>
          ) : null}
        </div>
        <p className="text-base text-muted-foreground">{formatDue(item.dueAt)}</p>
        <Stars total={item.total} filled={item.bestPassed} />
      </div>
      {item.done ? null : (
        <Button asChild size="lg" className="rounded-full px-6 text-base">
          <Link href={`/bai/${item.assignmentId}/${item.problemId}`}>
            {item.attempted ? "Làm tiếp" : "Bắt đầu"}
          </Link>
        </Button>
      )}
    </div>
  );
}
