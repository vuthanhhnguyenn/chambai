"use client";

import { useState } from "react";
import { CheckCircle2Icon, RotateCcwIcon, XCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "@/components/Markdown";
import { Stars } from "@/components/Stars";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { revealHint, type PhysicsOption, type PhysicsQuestionKind, type RevealMode } from "@/lib/physics/grade";
import { cn } from "@/lib/utils";
import { useAnswerSignals } from "./useAnswerSignals";

export type StudentPhysicsQuestion = {
  id: string;
  ord: number;
  kind: PhysicsQuestionKind;
  prompt_md: string;
  note_md: string;
  image_url: string | null;
  options: PhysicsOption[];
};

type SubmitOutcome = {
  correctCount: number;
  totalCount: number;
  results: Record<string, boolean>;
  revealed: boolean;
  correctAnswers: Record<string, string>;
  explanations: Record<string, string>;
};

export function PhysicsQuizPlayer({
  assignmentId,
  questions,
  bestCorrect: initialBestCorrect,
  attemptsUsed: initialAttemptsUsed,
  maxAttempts: initialMaxAttempts,
  revealMode,
  hasDue,
  initialReveal,
}: {
  assignmentId: string;
  questions: StudentPhysicsQuestion[];
  bestCorrect: number | null;
  attemptsUsed: number;
  maxAttempts: number | null;
  revealMode: RevealMode;
  hasDue: boolean;
  initialReveal: { correctAnswers: Record<string, string>; explanations: Record<string, string> } | null;
}) {
  const signals = useAnswerSignals(questions.map((q) => q.id));
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null);
  const [encouragement, setEncouragement] = useState<string>("");
  const [bestCorrect, setBestCorrect] = useState<number | null>(initialBestCorrect);
  const [attemptsUsed, setAttemptsUsed] = useState<number>(initialAttemptsUsed);
  const [maxAttempts, setMaxAttempts] = useState<number | null>(initialMaxAttempts);

  const outOfAttempts = maxAttempts !== null && attemptsUsed >= maxAttempts;

  function setAnswer(questionId: string, value: string) {
    if (outcome || outOfAttempts) return;
    const q = questions.find((x) => x.id === questionId);
    if (q) signals.onAnswer(questionId, value, answers[questionId] ?? "", q.kind);
    setAnswers((cur) => ({ ...cur, [questionId]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (outOfAttempts || submitting || outcome || questions.length === 0) return;

    const unanswered = questions.filter((q) => !(answers[q.id] ?? "").trim()).length;
    if (unanswered > 0 && !confirm(`Còn ${unanswered} câu chưa trả lời. Em vẫn muốn nộp bài chứ?`)) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/physics/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId, answers, signals: signals.snapshot() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Nộp bài thất bại.");
        return;
      }
      setOutcome(data);
      if (typeof data.correctCount === "number") {
        setBestCorrect((prev) =>
          prev === null ? data.correctCount : Math.max(prev, data.correctCount),
        );
      }
      if (typeof data.attemptsUsed === "number") {
        setAttemptsUsed(data.attemptsUsed);
      } else {
        setAttemptsUsed((c) => c + 1);
      }
      if (data.maxAttempts === null || typeof data.maxAttempts === "number") {
        setMaxAttempts(data.maxAttempts);
      }
      const msg =
        data.correctCount === data.totalCount
          ? "Xuất sắc! Em đã trả lời đúng hết tất cả các câu."
          : data.correctCount > 0
            ? "Làm tốt lắm! Xem lại các câu chưa đúng bên dưới rồi thử lại nhé."
            : "Chưa đúng câu nào, nhưng không sao! Xem lại rồi thử lại nhé.";
      setEncouragement(msg);
      toast.success(`Đã nộp! Em làm đúng ${data.correctCount}/${data.totalCount} câu.`);
    } catch {
      toast.error("Lỗi mạng khi nộp bài.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleRetry() {
    if (outOfAttempts) return;
    setAnswers({});
    signals.reset();
    setOutcome(null);
    setEncouragement("");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-muted/40 px-4 py-3 text-base">
        <div>
          {bestCorrect !== null ? (
            <>
              Thành tích tốt nhất:{" "}
              <span className="font-bold text-primary">
                {bestCorrect}/{questions.length} câu
              </span>
            </>
          ) : (
            <span>Chưa có bài nộp nào.</span>
          )}
        </div>
        <div className="text-sm font-medium text-muted-foreground">
          {maxAttempts !== null ? (
            <>
              Lượt làm: {attemptsUsed}/{maxAttempts}
              {outOfAttempts ? (
                <span className="ml-1.5 font-semibold text-amber-700">(Đã hết lượt)</span>
              ) : null}
            </>
          ) : (
            `Đã làm: ${attemptsUsed} lần (không giới hạn)`
          )}
        </div>
      </div>

      {outOfAttempts && !outcome ? (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-base font-medium text-amber-900"
        >
          <p>
            Em đã dùng hết số lượt làm bài cho phép ({attemptsUsed}/{maxAttempts} lượt).
          </p>
          {bestCorrect !== null ? (
            <p className="mt-1 text-sm text-amber-800">
              Thành tích tốt nhất được ghi nhận: {bestCorrect}/{questions.length} câu.
            </p>
          ) : null}
        </div>
      ) : null}

      {outcome ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-primary/30 bg-card p-6 shadow-sm">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-primary">
              Kết quả: Đúng {outcome.correctCount}/{outcome.totalCount} câu
            </h2>
            <p className="text-base text-muted-foreground">{encouragement}</p>
          </div>
          <div className="flex items-center gap-4">
            <Stars total={outcome.totalCount} filled={outcome.correctCount} />
            {!outOfAttempts ? (
              <Button type="button" onClick={handleRetry} variant="outline" className="rounded-full">
                <RotateCcwIcon className="mr-2 size-4" /> Làm lại
              </Button>
            ) : (
              <span className="text-sm font-medium text-amber-700">Đã hết lượt làm lại</span>
            )}
          </div>
        </div>
      ) : null}

      {questions.length === 0 ? (
        <p className="rounded-3xl border bg-card p-8 text-center text-base text-muted-foreground">
          Đề bài hiện chưa có câu hỏi nào.
        </p>
      ) : (
        <div className="space-y-5">
          {questions.map((q) => {
            const val = answers[q.id] ?? "";
            const graded = outcome !== null;
            const locked = graded || outOfAttempts;
            const isOk = graded ? outcome.results[q.id] === true : null;
            const shown = graded ? (outcome.revealed ? outcome : null) : initialReveal;
            const hint = graded && !outcome.revealed ? revealHint(revealMode, hasDue) : null;

            return (
              <div
                key={q.id}
                ref={signals.register(q.id)}
                className={cn(
                  "space-y-4 rounded-3xl border bg-card p-6 shadow-sm",
                  graded && isOk && "border-emerald-300 bg-emerald-50/30",
                  graded && !isOk && "border-red-300 bg-red-50/30",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary">
                    Câu {q.ord} · {q.kind === "mcq" ? "Trắc nghiệm" : "Điền đáp án"}
                  </span>
                  {graded ? (
                    isOk ? (
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700">
                        <CheckCircle2Icon className="size-4" /> Đúng
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-red-700">
                        <XCircleIcon className="size-4" /> Chưa đúng
                      </span>
                    )
                  ) : null}
                </div>

                <div className="[&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
                  <Markdown>{q.prompt_md}</Markdown>
                </div>

                {q.note_md ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-base text-amber-950">
                    <p className="mb-1 text-xs font-bold tracking-wide text-amber-800 uppercase">
                      Gợi ý / Lưu ý
                    </p>
                    <Markdown className="space-y-1.5 text-base leading-relaxed [&>p]:m-0 [&_code]:rounded [&_code]:bg-amber-100/80 [&_code]:px-1 [&_code]:font-mono [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
                      {q.note_md}
                    </Markdown>
                  </div>
                ) : null}

                {q.image_url ? (
                  <div className="rounded-2xl border bg-white p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={q.image_url}
                      alt={`Hình minh họa câu ${q.ord}`}
                      className="max-h-80 rounded-xl object-contain"
                    />
                  </div>
                ) : null}

                {q.kind === "mcq" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const selected = val === opt.id;
                      const isCorrectOpt = shown !== null && shown.correctAnswers[q.id] === opt.id;
                      return (
                        <div
                          key={opt.id}
                          role="button"
                          tabIndex={locked ? -1 : 0}
                          aria-pressed={selected}
                          aria-disabled={locked}
                          onClick={() => {
                            if (!locked) setAnswer(q.id, opt.id);
                          }}
                          onKeyDown={(e) => {
                            if (!locked && (e.key === "Enter" || e.key === " ")) {
                              e.preventDefault();
                              setAnswer(q.id, opt.id);
                            }
                          }}
                          className={cn(
                            "flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors",
                            !locked && "cursor-pointer",
                            locked && !graded && "cursor-not-allowed opacity-75",
                            !locked && selected && "border-primary bg-primary/5 ring-2 ring-primary/20",
                            !locked && !selected && "hover:border-primary/50 hover:bg-muted/40",
                            graded && isCorrectOpt && "border-emerald-500 bg-emerald-50",
                            graded && shown !== null && selected && !isCorrectOpt && "border-red-500 bg-red-50",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "bg-muted",
                            )}
                          >
                            {opt.id}
                          </span>
                          <div className="min-w-0 flex-1 pt-0.5">
                            <Markdown className="space-y-1 text-base leading-relaxed [&>p]:m-0 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_.katex-display]:overflow-x-auto">
                              {opt.text}
                            </Markdown>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Input
                      value={val}
                      disabled={locked}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      onPaste={() => signals.onPaste(q.id)}
                      placeholder={
                        outOfAttempts && !graded ? "Đã hết lượt làm bài" : "Nhập đáp án của em..."
                      }
                      className="max-w-md rounded-xl text-base"
                    />
                    {shown && !(graded && isOk) && shown.correctAnswers[q.id] ? (
                      <p className="text-sm font-medium text-emerald-700">
                        Đáp án đúng:{" "}
                        <span className="font-bold">{shown.correctAnswers[q.id]}</span>
                      </p>
                    ) : null}
                  </div>
                )}

                {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}

                {shown?.explanations[q.id] ? (
                  <div className="rounded-2xl border bg-muted/40 p-4 text-base [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
                    <p className="mb-1 text-xs font-bold text-muted-foreground uppercase">Lời giải</p>
                    <Markdown>{shown.explanations[q.id]}</Markdown>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {!outcome && !outOfAttempts && questions.length > 0 ? (
        <div className="flex justify-end">
          <Button type="submit" size="lg" className="rounded-full px-8 text-base" disabled={submitting}>
            {submitting ? "Đang chấm bài..." : "Nộp bài"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
