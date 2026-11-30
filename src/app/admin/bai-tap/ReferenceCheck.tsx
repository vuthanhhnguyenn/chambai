"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CodeEditor } from "@/components/CodeEditor";
import { ResultPanel } from "@/components/ResultPanel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STARTER_CODE } from "@/content/starter-code";
import type { GradeResult } from "@/lib/grading/grade-submission";
import type { Language } from "@/lib/judge/types";

const LANG_LABEL: Record<Language, string> = { cpp: "C++", python: "Python" };
const GENERIC_ERROR = "Có lỗi xảy ra, thử lại nhé.";

export function ReferenceCheck({
  problemId,
  languages,
  testCount,
}: {
  problemId: string;
  languages: Language[];
  testCount: number;
}) {
  const [language, setLanguage] = useState<Language>(languages[0] ?? "cpp");
  const [code, setCode] = useState<string>(STARTER_CODE[languages[0] ?? "cpp"]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);

  function changeLanguage(l: Language) {
    setLanguage(l);
    setCode(STARTER_CODE[l]);
  }

  async function check() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problemId, assignmentId: null, language, source: code }),
      });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const m = (json as { message?: unknown } | null)?.message;
        toast.error(typeof m === "string" ? m : GENERIC_ERROR);
        return;
      }
      setResult(json as GradeResult);
    } catch {
      toast.error(GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          Kiểm tra bằng lời giải mẫu
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Kiểm tra bằng lời giải mẫu</DialogTitle>
        </DialogHeader>
        <Select value={language} onValueChange={(v) => changeLanguage(v as Language)} disabled={busy}>
          <SelectTrigger aria-label="Ngôn ngữ" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {languages.map((l) => (
              <SelectItem key={l} value={l}>
                {LANG_LABEL[l]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <CodeEditor value={code} onChange={setCode} language={language} />
        <div className="flex items-center gap-3">
          <Button type="button" disabled={busy} onClick={check}>
            Kiểm tra
          </Button>
          <span className="text-sm text-muted-foreground">Mỗi lần kiểm tra tốn {testCount} lượt máy chấm.</span>
        </div>
        {result ? <ResultPanel result={result} /> : null}
      </DialogContent>
    </Dialog>
  );
}
