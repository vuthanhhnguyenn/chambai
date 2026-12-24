"use client";

import { CheckCircle2Icon, ClockIcon, XCircleIcon, BugIcon } from "lucide-react";
import { FadeUpList } from "@/components/motion/FadeUpList";
import { StarBurst } from "@/components/motion/StarBurst";
import type { GradeResult, TestView } from "@/lib/grading/grade-submission";
import type { Verdict } from "@/lib/grading/verdict";
import { cn } from "@/lib/utils";

const LABELS: Record<Verdict, string> = {
  AC: "Đúng rồi!",
  WA: "Kết quả chưa khớp",
  TLE: "Chạy quá lâu",
  RE: "Chương trình bị lỗi khi chạy",
};

function VerdictIcon({ verdict }: { verdict: Verdict }) {
  const cls = "size-6 shrink-0";
  if (verdict === "AC") return <CheckCircle2Icon className={cn(cls, "text-emerald-600")} />;
  if (verdict === "TLE") return <ClockIcon className={cn(cls, "text-orange-500")} />;
  if (verdict === "RE") return <BugIcon className={cn(cls, "text-orange-500")} />;
  return <XCircleIcon className={cn(cls, "text-rose-500")} />;
}

function Block({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="text-sm font-medium text-muted-foreground">{label}</div>
      <pre className="max-h-40 overflow-auto rounded-xl bg-muted p-2 font-mono text-sm whitespace-pre-wrap break-all">
        {text}
      </pre>
    </div>
  );
}

function TestRow({ t }: { t: TestView }) {
  return (
    <div className="space-y-2 rounded-2xl border bg-card p-3" data-verdict={t.verdict}>
      <div className="flex items-center gap-3">
        <VerdictIcon verdict={t.verdict} />
        <span className="font-medium">Test {t.ord}</span>
        <span className="font-medium">{LABELS[t.verdict]}</span>
        {t.timeMs != null ? (
          <span className="ml-auto text-sm text-muted-foreground">{t.timeMs} ms</span>
        ) : null}
      </div>
      {t.input !== undefined ? (
        <div className="grid gap-2 md:grid-cols-3">
          <Block label="Input" text={t.input} />
          <Block label="Kết quả đúng" text={t.expected ?? ""} />
          {t.actual !== undefined ? <Block label="Kết quả của em" text={t.actual} /> : null}
        </div>
      ) : null}
    </div>
  );
}

export function ResultPanel({ result }: { result: GradeResult }) {
  if (result.status === "queued" || result.status === "system_error") {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900" role="status">
        {result.message ?? "Bài của em đang chờ chấm."}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="result-panel">
      {result.status === "compile_error" ? (
        <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4">
          <div className="font-medium text-rose-800">Code có lỗi, máy chưa chạy được</div>
          {result.compileOutput ? (
            <pre className="max-h-40 overflow-auto rounded-xl bg-white p-2 font-mono text-sm whitespace-pre-wrap break-all">
              {result.compileOutput}
            </pre>
          ) : null}
        </div>
      ) : (
        <FadeUpList className="space-y-2" stagger={0.12}>
          {result.tests.map((t) => (
            <TestRow key={t.ord} t={t} />
          ))}
        </FadeUpList>
      )}

      {result.message ? (
        <div className="space-y-2 rounded-2xl bg-primary/10 p-4">
          <StarBurst
            count={result.total}
            filled={result.passed}
            celebrate={result.outcome === "all_passed"}
          />
          <p className="text-lg font-bold text-primary">{result.message}</p>
        </div>
      ) : null}
    </div>
  );
}
