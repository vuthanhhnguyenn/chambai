"use client";

import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { ProblemInput } from "@/lib/admin/problems";
import type { TestVisibility } from "@/lib/grading/visibility";
import type { Language } from "@/lib/judge/types";
import { deleteProblemAction, saveProblemAction } from "./actions";
import { VISIBILITY_OPTIONS } from "./visibility-options";

// Markdown + KaTeX khá nặng: chỉ tải khi bấm "Xem trước".
const Markdown = dynamic(() => import("@/components/Markdown").then((m) => m.Markdown));

const LANGS: { id: Language; label: string }[] = [
  { id: "cpp", label: "C++" },
  { id: "python", label: "Python" },
];
const MAX_TESTS = 20;

const EMPTY: ProblemInput = {
  title: "",
  statementMd: "",
  languages: ["cpp", "python"],
  timeLimitMs: 1000,
  memoryLimitKb: 262144,
  testVisibility: "sample",
  tests: [],
};

export function ProblemForm({
  problemId,
  initial,
}: {
  problemId: string | null;
  initial: ProblemInput | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState<ProblemInput>(initial ?? EMPTY);

  const patch = (p: Partial<ProblemInput>) => setForm((f) => ({ ...f, ...p }));
  const patchTest = (i: number, p: Partial<ProblemInput["tests"][number]>) =>
    patch({ tests: form.tests.map((t, j) => (j === i ? { ...t, ...p } : t)) });

  function toggleLang(l: Language, on: boolean) {
    patch({ languages: on ? [...form.languages, l] : form.languages.filter((x) => x !== l) });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await saveProblemAction(problemId, form);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success("Đã lưu bài");
      if (problemId === null) router.push(`/admin/bai-tap/${r.id}`);
      else router.refresh();
    });
  }

  function remove() {
    if (!problemId || !window.confirm("Xóa bài này? Các bài nộp liên quan cũng bị xóa và không khôi phục được.")) return;
    startTransition(async () => {
      await deleteProblemAction(problemId);
      router.push("/admin/bai-tap");
    });
  }

  return (
    <form onSubmit={save} className="max-w-4xl space-y-6">
      <div className="space-y-1">
        <Label htmlFor="title">Tiêu đề</Label>
        <Input id="title" value={form.title} maxLength={200} onChange={(e) => patch({ title: e.target.value })} required />
      </div>

      <div className="space-y-1">
        <Label>Đề bài (markdown)</Label>
        <Tabs defaultValue="write">
          <TabsList>
            <TabsTrigger value="write">Viết</TabsTrigger>
            <TabsTrigger value="preview">Xem trước</TabsTrigger>
          </TabsList>
          <TabsContent value="write">
            <Textarea
              aria-label="Đề bài"
              rows={12}
              className="font-mono"
              value={form.statementMd}
              onChange={(e) => patch({ statementMd: e.target.value })}
            />
          </TabsContent>
          <TabsContent value="preview">
            <div className="min-h-40 rounded-xl border bg-card p-4">
              <Markdown>{form.statementMd}</Markdown>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <div className="flex flex-wrap items-end gap-6">
        {LANGS.map((l) => (
          <label key={l.id} className="flex items-center gap-2">
            <Checkbox
              checked={form.languages.includes(l.id)}
              onCheckedChange={(v) => toggleLang(l.id, v === true)}
            />
            {l.label}
          </label>
        ))}
        <div className="space-y-1">
          <Label htmlFor="time-limit">Giới hạn thời gian (ms)</Label>
          <Input
            id="time-limit"
            type="number"
            min={100}
            max={5000}
            className="w-40"
            value={form.timeLimitMs}
            onChange={(e) => patch({ timeLimitMs: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="test-visibility">Sau khi nộp, học sinh thấy</Label>
          <select
            id="test-visibility"
            className="h-9 rounded-lg border bg-card px-3 text-sm"
            value={form.testVisibility}
            onChange={(e) => patch({ testVisibility: e.target.value as TestVisibility })}
          >
            {VISIBILITY_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="font-bold">Test ({form.tests.length}/{MAX_TESTS})</h2>
        {form.tests.map((t, i) => (
          <div key={i} className="space-y-2 rounded-xl border bg-card p-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`in-${i}`}>Input</Label>
                <Textarea id={`in-${i}`} rows={4} className="font-mono" value={t.input} onChange={(e) => patchTest(i, { input: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`out-${i}`}>Output</Label>
                <Textarea id={`out-${i}`} rows={4} className="font-mono" value={t.expectedOutput} onChange={(e) => patchTest(i, { expectedOutput: e.target.value })} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2">
                <Checkbox checked={t.isSample} onCheckedChange={(v) => patchTest(i, { isSample: v === true })} />
                Test mẫu
              </label>
              <Button type="button" variant="outline" size="sm" onClick={() => patch({ tests: form.tests.filter((_, j) => j !== i) })}>
                Xóa
              </Button>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={form.tests.length >= MAX_TESTS}
          onClick={() => patch({ tests: [...form.tests, { input: "", expectedOutput: "", isSample: false }] })}
        >
          + Thêm test
        </Button>
      </div>

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          Lưu bài
        </Button>
        {problemId ? (
          <Button type="button" variant="outline" disabled={pending} onClick={remove}>
            Xóa bài
          </Button>
        ) : null}
      </div>
    </form>
  );
}
