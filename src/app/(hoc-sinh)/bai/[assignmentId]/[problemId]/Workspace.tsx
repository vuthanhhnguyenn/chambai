"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CodeEditor } from "@/components/CodeEditor";
import { ResultPanel } from "@/components/ResultPanel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { STARTER_CODE } from "@/content/starter-code";
import type { GradeResult } from "@/lib/grading/grade-submission";
import type { Language, RunResult } from "@/lib/judge/types";

export type WorkspaceProblem = {
  id: string;
  title: string;
  sample_tests: { input: string; output: string }[];
  languages: Language[];
};

const LANG_LABEL: Record<Language, string> = { cpp: "C++", python: "Python" };
const GENERIC_ERROR = "Có lỗi xảy ra, em thử lại nhé.";

const draftKey = (problemId: string, language: Language) => `draft:${problemId}:${language}`;

function readDraft(problemId: string, language: Language): string {
  try {
    const v = localStorage.getItem(draftKey(problemId, language));
    if (v !== null) return v;
  } catch {
    /* localStorage không dùng được: bỏ qua */
  }
  return STARTER_CODE[language];
}

function writeDraft(problemId: string, language: Language, code: string) {
  try {
    localStorage.setItem(draftKey(problemId, language), code);
  } catch {
    /* bỏ qua */
  }
}

function runOutputText(r: RunResult): string {
  switch (r.status) {
    case "ok":
      return r.stdout;
    case "compile_error":
      return r.compileOutput || r.stderr || "Code có lỗi, máy chưa chạy được";
    case "time_limit":
      return "Chạy quá lâu";
    case "runtime_error":
      return `${r.stdout}${r.stderr ? `\n${r.stderr}` : ""}` || "Chương trình bị lỗi khi chạy";
    default:
      return "Máy chấm đang trục trặc, em thử lại nhé.";
  }
}

export function Workspace({
  assignmentId,
  problem,
  statement,
}: {
  assignmentId: string;
  problem: WorkspaceProblem;
  /** Đề bài đã dựng sẵn ở server, để trình duyệt không phải tải bộ Markdown + KaTeX. */
  statement: ReactNode;
}) {
  const [language, setLanguage] = useState<Language>(problem.languages[0] ?? "cpp");
  const [code, setCode] = useState<string>(STARTER_CODE[problem.languages[0] ?? "cpp"]);
  const [loaded, setLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [resultKey, setResultKey] = useState(0);
  const [runOpen, setRunOpen] = useState(false);
  const [stdin, setStdin] = useState("");
  const [runOutput, setRunOutput] = useState<string | null>(null);

  const busy = submitting || running;

  // Đọc bản nháp sau khi tải trang (localStorage chỉ có ở trình duyệt).
  useEffect(() => {
    setCode(readDraft(problem.id, language));
    setLoaded(true);
    // chỉ chạy một lần khi mở trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tự lưu nháp sau 500ms không gõ.
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => writeDraft(problem.id, language, code), 500);
    return () => clearTimeout(t);
  }, [code, language, loaded, problem.id]);

  function changeLanguage(next: Language) {
    writeDraft(problem.id, language, code);
    setLanguage(next);
    setCode(readDraft(problem.id, next));
  }

  async function post(url: string, body: unknown): Promise<{ ok: boolean; status: number; json: unknown }> {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json: unknown = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, json };
  }

  function errorMessage(json: unknown): string {
    const m = (json as { message?: unknown } | null)?.message;
    return typeof m === "string" ? m : GENERIC_ERROR;
  }

  async function submit() {
    if (busy) return;
    setSubmitting(true);
    try {
      const r = await post("/api/submit", {
        problemId: problem.id,
        assignmentId,
        language,
        source: code,
      });
      if (!r.ok) {
        toast.error(errorMessage(r.json));
        return;
      }
      setResult(r.json as GradeResult);
      setResultKey((k) => k + 1);
    } catch {
      toast.error(GENERIC_ERROR);
    } finally {
      setSubmitting(false);
    }
  }

  async function run() {
    if (busy) return;
    setRunOpen(true);
    setRunning(true);
    try {
      const r = await post("/api/run", { problemId: problem.id, language, source: code, stdin });
      if (!r.ok) {
        toast.error(errorMessage(r.json));
        return;
      }
      setRunOutput(runOutputText((r.json as { result: RunResult }).result));
    } catch {
      toast.error(GENERIC_ERROR);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-4">
        <h1 className="text-[28px] leading-tight font-bold">{problem.title}</h1>
        {statement}
        {problem.sample_tests.map((s, i) => (
          <div key={i} className="space-y-2 rounded-2xl border bg-card p-4">
            <h2 className="font-bold">Ví dụ {i + 1}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="min-w-0">
                <div className="text-sm font-medium text-muted-foreground">Input</div>
                <pre className="overflow-auto rounded-xl bg-muted p-2 font-mono text-sm">{s.input}</pre>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-muted-foreground">Output</div>
                <pre className="overflow-auto rounded-xl bg-muted p-2 font-mono text-sm">{s.output}</pre>
              </div>
            </div>
          </div>
        ))}
      </section>

      <section className="min-w-0 space-y-4">
        <Select value={language} onValueChange={(v) => changeLanguage(v as Language)} disabled={busy}>
          <SelectTrigger aria-label="Ngôn ngữ" className="w-40 rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {problem.languages.map((l) => (
              <SelectItem key={l} value={l}>
                {LANG_LABEL[l]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <CodeEditor value={code} onChange={setCode} language={language} />

        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={run}>
            Chạy thử
          </Button>
          <Button
            type="button"
            size="lg"
            className="rounded-full px-8 text-base"
            disabled={busy}
            onClick={submit}
          >
            {submitting ? "Đang chấm…" : "Nộp bài"}
          </Button>
        </div>

        {runOpen ? (
          <div className="space-y-3 rounded-2xl border bg-card p-4">
            <div className="space-y-1">
              <Label htmlFor="run-input">Input của em</Label>
              <Textarea
                id="run-input"
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}
                className="font-mono"
                rows={3}
              />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-medium">Output</div>
              <pre
                data-testid="run-output"
                className="max-h-40 min-h-10 overflow-auto rounded-xl bg-muted p-2 font-mono text-sm whitespace-pre-wrap break-all"
              >
                {running ? "Đang chạy…" : (runOutput ?? "")}
              </pre>
            </div>
          </div>
        ) : null}

        {result ? <ResultPanel key={resultKey} result={result} /> : null}
      </section>
    </div>
  );
}
