"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUpIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { parseProblemsMarkdown } from "@/lib/admin/import-problems";
import type { TestVisibility } from "@/lib/grading/visibility";
import type { Language } from "@/lib/judge/types";
import { importProblemsAction } from "../actions";
import { VISIBILITY_OPTIONS } from "../visibility-options";

const LANG_LABEL: Record<Language, string> = { cpp: "C++", python: "Python" };
const LANG_CHOICES: { id: string; label: string; value: Language[] }[] = [
  { id: "cpp", label: "C++", value: ["cpp"] },
  { id: "python", label: "Python", value: ["python"] },
  { id: "both", label: "C++ và Python", value: ["cpp", "python"] },
];
const SELECT_CLASS = "h-9 rounded-lg border bg-card px-3 text-sm";
const norm = (s: string) => s.trim().toLowerCase().normalize("NFC");

export function ImportPanel({ existingTitles }: { existingTitles: string[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [lang, setLang] = useState("cpp");
  const [visibility, setVisibility] = useState<TestVisibility>("sample");
  /** Lựa chọn của giáo viên theo vị trí bài; chưa chọn thì theo mặc định. */
  const [picked, setPicked] = useState<Record<number, boolean>>({});

  const items = useMemo(() => {
    const existing = new Set(existingTitles.map(norm));
    const languages = LANG_CHOICES.find((c) => c.id === lang)!.value;
    return parseProblemsMarkdown(text, { languages, testVisibility: visibility }).map((it) => ({
      ...it,
      duplicate: existing.has(norm(it.problem.title)),
    }));
  }, [text, lang, visibility, existingTitles]);
  // Bài trùng tên hoặc chưa có test mặc định không chọn, tránh tạo nhầm.
  const isPicked = (i: number) => picked[i] ?? (!items[i].duplicate && items[i].problem.tests.length > 0);
  const chosen = items.filter((_, i) => isPicked(i));

  async function openFile(file: File) {
    const content = await file.text();
    setText(content);
    setFileName(file.name);
    setPicked({});
  }

  function save() {
    startTransition(async () => {
      try {
        const results = await importProblemsAction(chosen.map((c) => c.problem));
        const failed = results.filter((r) => !r.ok);
        if (failed.length === 0) {
          toast.success(`Đã tạo ${results.length} bài`);
          router.push("/admin/bai-tap");
          return;
        }
        toast.error(`Chưa tạo được: ${failed.map((f) => f.title).join("; ")}. Các bài còn lại đã tạo xong.`);
        // Chỉ giữ chọn các bài lỗi, để bấm lại không tạo trùng.
        const bad = new Set(failed.map((f) => f.title));
        setPicked(Object.fromEntries(items.map((it, i) => [i, isPicked(i) && bad.has(it.problem.title)])));
      } catch {
        toast.error("Không lưu được. Xem lại danh sách bài tập trước khi thử lại.");
      }
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end gap-6 rounded-xl border bg-card p-4">
        <div className="space-y-1">
          <div className="text-sm font-medium">File .md hoặc .txt</div>
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-primary px-3 text-sm font-medium text-primary-foreground focus-within:ring-2 focus-within:ring-ring">
            <FileUpIcon className="size-4" />
            {fileName || "Chọn file"}
            <input
              id="import-file"
              type="file"
              accept=".md,.txt,text/markdown,text/plain"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void openFile(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <div className="space-y-1">
          <Label htmlFor="import-lang">Ngôn ngữ</Label>
          <select id="import-lang" className={SELECT_CLASS} value={lang} onChange={(e) => setLang(e.target.value)}>
            {LANG_CHOICES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="import-visibility">Sau khi nộp, học sinh thấy</Label>
          <select
            id="import-visibility"
            className={SELECT_CLASS}
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as TestVisibility)}
          >
            {VISIBILITY_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {fileName && items.length === 0 ? (
        <p className="text-destructive">
          Không thấy bài nào trong {fileName}. Mỗi bài cần dòng “## Tên bài”, mục “**Đề:**” và bảng test.
        </p>
      ) : null}

      {items.length > 0 ? (
        <>
          <ul className="space-y-3">
            {items.map((it, i) => (
              <li key={i} className="rounded-xl border bg-card p-4">
                <label className="flex items-center gap-3">
                  <Checkbox checked={isPicked(i)} onCheckedChange={(v) => setPicked((p) => ({ ...p, [i]: v === true }))} />
                  <span className="font-medium">{it.problem.title}</span>
                  <span className="ml-auto text-sm text-muted-foreground">
                    {it.problem.tests.length} test ({it.problem.tests.filter((t) => t.isSample).length} mẫu),{" "}
                    {it.problem.languages.map((l) => LANG_LABEL[l]).join(", ")}, {it.problem.timeLimitMs} ms
                  </span>
                </label>
                {it.duplicate || it.warnings.length > 0 ? (
                  <p className="mt-1 pl-7 text-sm text-orange-700">
                    {[...(it.duplicate ? ["đã có bài trùng tên"] : []), ...it.warnings].join("; ")}
                  </p>
                ) : null}
                <details className="mt-2 pl-7 text-sm">
                  <summary className="cursor-pointer text-primary">Xem đề và test</summary>
                  <pre className="mt-2 rounded-lg bg-muted p-3 whitespace-pre-wrap">{it.problem.statementMd}</pre>
                  <ul className="mt-2 space-y-1">
                    {it.problem.tests.map((t, k) => (
                      <li key={k} className="grid grid-cols-[5rem_1fr_1fr] gap-2">
                        <span>
                          Test {k + 1}
                          {t.isSample ? " ★" : ""}
                        </span>
                        <pre className="overflow-x-auto rounded bg-muted px-2">{t.input}</pre>
                        <pre className="overflow-x-auto rounded bg-muted px-2">{t.expectedOutput}</pre>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
          <Button type="button" disabled={pending || chosen.length === 0 || chosen.length > 50} onClick={save}>
            {pending ? "Đang tạo…" : `Tạo ${chosen.length} bài`}
          </Button>
        </>
      ) : null}
    </div>
  );
}
