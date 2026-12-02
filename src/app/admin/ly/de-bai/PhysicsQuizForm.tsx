"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, FileUpIcon, ImagePlusIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PhysicsQuestionInput, PhysicsQuizInput } from "@/lib/admin/physics";
import type { PhysicsQuestionKind } from "@/lib/physics/grade";
import { parseQuizMarkdown } from "@/lib/physics/import-quiz";
import { deletePhysicsQuizAction, savePhysicsQuizAction } from "../actions";

const DEFAULT_OPTIONS = [
  { id: "A", text: "" },
  { id: "B", text: "" },
  { id: "C", text: "" },
  { id: "D", text: "" },
];

function emptyQuestion(): PhysicsQuestionInput {
  return {
    kind: "mcq",
    prompt_md: "",
    note_md: "",
    image_url: null,
    options: DEFAULT_OPTIONS.map((o) => ({ ...o })),
    correct_answer: "A",
    explanation_md: "",
    min_seconds: null,
  };
}

export function PhysicsQuizForm({
  quizId,
  initial,
}: {
  quizId: string | null;
  initial: PhysicsQuizInput | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [descriptionMd, setDescriptionMd] = useState(initial?.description_md ?? "");
  const [questions, setQuestions] = useState<PhysicsQuestionInput[]>(
    initial?.questions.length ? initial.questions : [emptyQuestion()],
  );
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);

  function updateQuestion(idx: number, patch: Partial<PhysicsQuestionInput>) {
    setQuestions((cur) => cur.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function changeKind(idx: number, kind: PhysicsQuestionKind) {
    setQuestions((cur) =>
      cur.map((q, i) => {
        if (i !== idx) return q;
        if (kind === "mcq") {
          return {
            ...q,
            kind,
            options: q.options.length >= 2 ? q.options : DEFAULT_OPTIONS.map((o) => ({ ...o })),
            correct_answer: q.options.some((o) => o.id === q.correct_answer) ? q.correct_answer : "A",
          };
        }
        return { ...q, kind, correct_answer: q.kind === "fill" ? q.correct_answer : "" };
      }),
    );
  }

  function moveQuestion(idx: number, delta: -1 | 1) {
    setQuestions((cur) => {
      const target = idx + delta;
      if (target < 0 || target >= cur.length) return cur;
      const next = [...cur];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  function removeQuestion(idx: number) {
    if (questions.length <= 1) {
      toast.error("Đề phải có ít nhất 1 câu hỏi.");
      return;
    }
    setQuestions((cur) => cur.filter((_, i) => i !== idx));
  }

  async function uploadImage(idx: number, file: File) {
    setUploadingIdx(idx);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/physics/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Tải ảnh thất bại.");
        return;
      }
      updateQuestion(idx, { image_url: data.url });
      toast.success("Đã tải ảnh lên.");
    } catch {
      toast.error("Lỗi mạng khi tải ảnh.");
    } finally {
      setUploadingIdx(null);
    }
  }

  function handlePasteImage(idx: number, e: React.ClipboardEvent) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void uploadImage(idx, file);
          break;
        }
      }
    }
  }

  async function importFile(file: File) {
    const result = parseQuizMarkdown(await file.text());
    if (!result.questions.length) {
      toast.error(result.warnings[0] ?? "Không đọc được câu hỏi nào.");
      return;
    }
    const imported: PhysicsQuestionInput[] = result.questions.map((q) => ({ ...q }));
    const formEmpty = questions.length === 1 && questions[0].prompt_md.trim() === "";
    let replace = formEmpty;
    if (!formEmpty) {
      replace = confirm(
        `Thay toàn bộ ${questions.length} câu hiện tại bằng ${imported.length} câu trong file?\nBấm Hủy để thêm vào cuối.`,
      );
    }
    setQuestions((cur) => (replace ? imported : [...cur, ...imported]));
    if (!title.trim() && result.title) setTitle(result.title);
    if (!descriptionMd.trim() && result.description_md) setDescriptionMd(result.description_md);
    setPreviewIdx(null);
    if (result.warnings.length) {
      const shown = result.warnings.slice(0, 5).join("\n");
      const more = result.warnings.length > 5 ? `\n+${result.warnings.length - 5} cảnh báo khác` : "";
      toast.error(`Đã nhập ${imported.length} câu, cần kiểm tra:\n${shown}${more}`);
    } else {
      toast.success(`Đã nhập ${imported.length} câu. Kiểm tra lại rồi bấm Lưu.`);
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await savePhysicsQuizAction(quizId, {
        title,
        description_md: descriptionMd,
        questions,
      });
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã lưu đề Vật lý.");
      router.push("/admin/ly/de-bai");
      router.refresh();
    });
  }

  function handleDelete() {
    if (!quizId || !confirm("Xóa đề Vật lý này? Các bài giao và bài nộp liên quan cũng sẽ bị xóa.")) return;
    startTransition(async () => {
      const res = await deletePhysicsQuizAction(quizId);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã xóa đề Vật lý.");
      router.push("/admin/ly/de-bai");
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="max-w-4xl space-y-6">
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-2">
          <Label htmlFor="quiz-title">Tiêu đề đề Vật lý</Label>
          <Input
            id="quiz-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Chương 1 - Dao động điều hòa"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="quiz-desc">Ghi chú / Hướng dẫn chung (tùy chọn, hỗ trợ Markdown & LaTeX $...$)</Label>
          <Textarea
            id="quiz-desc"
            value={descriptionMd}
            onChange={(e) => setDescriptionMd(e.target.value)}
            rows={2}
            placeholder="Ví dụ: Lấy $g = 10\\text{ m/s}^2$, $\\pi^2 = 10$."
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Danh sách câu hỏi ({questions.length} câu)</h2>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted">
              <FileUpIcon className="size-4" />
              Nhập từ file
              <input
                type="file"
                accept=".md,.txt,text/markdown,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void importFile(file);
                  e.target.value = "";
                }}
              />
            </label>
            <Button type="button" variant="outline" onClick={() => setQuestions((q) => [...q, emptyQuestion()])}>
              <PlusIcon className="mr-1 size-4" /> Thêm câu hỏi
            </Button>
          </div>
        </div>

        {questions.map((q, idx) => (
          <div key={idx} className="space-y-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-primary">Câu {idx + 1}</span>
              <div className="ml-2 flex rounded-lg border p-0.5 text-sm">
                <button
                  type="button"
                  onClick={() => changeKind(idx, "mcq")}
                  className={`rounded-md px-3 py-1 font-medium ${
                    q.kind === "mcq" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                  }`}
                >
                  Trắc nghiệm
                </button>
                <button
                  type="button"
                  onClick={() => changeKind(idx, "fill")}
                  className={`rounded-md px-3 py-1 font-medium ${
                    q.kind === "fill" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                  }`}
                >
                  Điền đáp án
                </button>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPreviewIdx(previewIdx === idx ? null : idx)}
                  title="Xem trước công thức"
                >
                  <EyeIcon className="mr-1 size-4" />
                  {previewIdx === idx ? "Ẩn xem trước" : "Xem trước"}
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => moveQuestion(idx, -1)}>
                  <ArrowUpIcon className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => moveQuestion(idx, 1)}>
                  <ArrowDownIcon className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => removeQuestion(idx)}>
                  <Trash2Icon className="size-4 text-destructive" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Nội dung câu hỏi (có thể gõ LaTeX $...$ và dán Ctrl+V ảnh trực tiếp vào ô này)</Label>
              <Textarea
                value={q.prompt_md}
                onChange={(e) => updateQuestion(idx, { prompt_md: e.target.value })}
                onPaste={(e) => handlePasteImage(idx, e)}
                rows={3}
                placeholder="Ví dụ: Một vật dao động điều hòa với phương trình $x = 5\cos(2\pi t)$ cm..."
                required
              />
            </div>

            <div className="space-y-1">
              <Label>Ghi chú / Gợi ý / Yêu cầu thêm cho câu này (tùy chọn)</Label>
              <Textarea
                value={q.note_md ?? ""}
                onChange={(e) => updateQuestion(idx, { note_md: e.target.value })}
                rows={2}
                placeholder="Ví dụ: Làm tròn đến 2 chữ số thập phân, hoặc gợi ý đổi đơn vị sang mét."
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
                <ImagePlusIcon className="size-4" />
                {uploadingIdx === idx ? "Đang tải ảnh..." : "Tải ảnh minh họa"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingIdx === idx}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadImage(idx, file);
                    e.target.value = "";
                  }}
                />
              </label>
              <Input
                value={q.image_url ?? ""}
                onChange={(e) => updateQuestion(idx, { image_url: e.target.value || null })}
                placeholder="Hoặc dán link ảnh (https://...)"
                className="max-w-md text-sm"
              />
              {q.image_url ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => updateQuestion(idx, { image_url: null })}>
                  Xóa ảnh
                </Button>
              ) : null}
            </div>

            {q.image_url ? (
              <div className="rounded-lg border bg-muted/30 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={q.image_url} alt={`Hình câu ${idx + 1}`} className="max-h-56 rounded object-contain" />
              </div>
            ) : null}

            {previewIdx === idx ? (
              <div className="rounded-lg border bg-muted/40 p-4">
                <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase">Xem trước</p>
                <Markdown>{q.prompt_md || "*Chưa có nội dung*"}</Markdown>
              </div>
            ) : null}

            {q.kind === "mcq" ? (
              <div className="space-y-2">
                <Label>Các đáp án (chọn nút tròn ở bên trái để đánh dấu đáp án đúng)</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => (
                    <div key={opt.id} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${idx}`}
                        checked={q.correct_answer === opt.id}
                        onChange={() => updateQuestion(idx, { correct_answer: opt.id })}
                        aria-label={`Đáp án đúng là ${opt.id}`}
                        className="size-4 accent-primary"
                      />
                      <span className="w-5 font-bold">{opt.id}.</span>
                      <Input
                        value={opt.text}
                        onChange={(e) => {
                          const nextOpts = q.options.map((o, j) =>
                            j === optIdx ? { ...o, text: e.target.value } : o,
                          );
                          updateQuestion(idx, { options: nextOpts });
                        }}
                        placeholder={`Nội dung đáp án ${opt.id} (hỗ trợ $...$)`}
                        required
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Đáp án đúng (nếu có nhiều cách viết, ngăn cách bằng dấu |, ví dụ: 9.8 | 9.8 m/s2)</Label>
                <Input
                  value={q.correct_answer}
                  onChange={(e) => updateQuestion(idx, { correct_answer: e.target.value })}
                  placeholder="Ví dụ: 20 | 20 cm"
                  required
                />
              </div>
            )}

            <div className="space-y-1">
              <Label>Thời gian tối thiểu (giây), để trống = tự tính</Label>
              <Input
                type="number"
                min={1}
                max={600}
                step={1}
                value={q.min_seconds ?? ""}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  updateQuestion(idx, { min_seconds: v === "" ? null : Math.min(600, Math.max(1, Math.round(Number(v)) || 1)) });
                }}
                placeholder="Tự tính"
                className="max-w-40"
              />
            </div>

            <div className="space-y-1">
              <Label>Lời giải chi tiết (tùy chọn, hiện cho học sinh sau khi nộp)</Label>
              <Textarea
                value={q.explanation_md ?? ""}
                onChange={(e) => updateQuestion(idx, { explanation_md: e.target.value })}
                rows={2}
                placeholder="Ví dụ: Áp dụng công thức $T = 2\pi/\omega = 1\\text{ s}$."
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu..." : "Lưu đề Vật lý"}
        </Button>
        <Button type="button" variant="outline" onClick={() => setQuestions((q) => [...q, emptyQuestion()])}>
          <PlusIcon className="mr-1 size-4" /> Thêm câu hỏi
        </Button>
        {quizId ? (
          <Button type="button" variant="destructive" className="ml-auto" onClick={handleDelete} disabled={pending}>
            Xóa đề
          </Button>
        ) : null}
      </div>
    </form>
  );
}
