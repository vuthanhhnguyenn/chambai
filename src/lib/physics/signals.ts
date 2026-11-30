import { z } from 'zod';

export const SIGNAL_THRESHOLDS = {
  maxMs: 6 * 60 * 60 * 1000,
  maxCount: 1000,
  fastMinSeconds: 3,
  fastMaxSeconds: 60,
  wordsPerSecond: 4,
  baseSecondsMcq: 2,
  baseSecondsFill: 5,
  formulaSeconds: 2,
  quickFixWindowMs: 3000,
  awayBeforeAnswerMs: 15000,
  manyAwayCount: 3,
  manyAwayMs: 60000,
  minQuestionsForFull: 3,
  fastRatio: 0.4,
  fastMinCount: 3,
} as const;

export type QuestionSignals = {
  viewMs: number;
  firstAnswerAtMs?: number;
  lastAnswerAtMs?: number;
  changes: number;
  awayCount: number;
  awayMs: number;
  awayBeforeAnswerMs: number;
  pasted: boolean;
};

export type SubmissionSignals = {
  questions: Record<string, QuestionSignals>;
  totalMs: number;
  awayCount: number;
  awayMs: number;
  userAgentMobile: boolean;
  partial: boolean;
};

export type FlagCode = 'FAST_CORRECT' | 'AWAY_THEN_ANSWER' | 'PASTE' | 'MANY_AWAY';

export type Flag = { questionId?: string; code: FlagCode; detail: string };

export type SignalQuestion = {
  id: string;
  kind: 'mcq' | 'fill';
  prompt_md: string;
  min_seconds: number | null;
};

const ms = z.number().finite().min(0).max(SIGNAL_THRESHOLDS.maxMs);
const count = z.number().finite().min(0).max(SIGNAL_THRESHOLDS.maxCount);

const questionSignalsSchema = z.object({
  viewMs: ms.default(0),
  firstAnswerAtMs: ms.optional(),
  lastAnswerAtMs: ms.optional(),
  changes: count.default(0),
  awayCount: count.default(0),
  awayMs: ms.default(0),
  awayBeforeAnswerMs: ms.default(0),
  pasted: z.boolean().default(false),
});

const topSchema = z.object({
  questions: z.record(z.string(), z.unknown()).default({}),
  totalMs: ms.default(0),
  awayCount: count.default(0),
  awayMs: ms.default(0),
  userAgentMobile: z.boolean().default(false),
  partial: z.boolean().default(false),
});

export function emptySignals(): SubmissionSignals {
  return { questions: {}, totalMs: 0, awayCount: 0, awayMs: 0, userAgentMobile: false, partial: true };
}

/** Làm sạch signals do trình duyệt gửi. Dữ liệu sai thì bỏ qua, không ném lỗi. */
export function sanitizeSignals(raw: unknown, questionIds: string[]): SubmissionSignals {
  try {
    const top = topSchema.safeParse(raw);
    if (!top.success) return emptySignals();
    const ids = new Set(questionIds);
    const questions: Record<string, QuestionSignals> = {};
    for (const [id, v] of Object.entries(top.data.questions)) {
      if (!ids.has(id)) continue;
      const q = questionSignalsSchema.safeParse(v);
      if (q.success) questions[id] = q.data;
    }
    return { ...top.data, questions };
  } catch {
    return emptySignals();
  }
}

export function fastThresholdSeconds(q: SignalQuestion): number {
  if (q.min_seconds !== null && q.min_seconds !== undefined) return q.min_seconds;
  const T = SIGNAL_THRESHOLDS;
  const formulas = q.prompt_md.match(/\$[^$]+\$/g) ?? [];
  const text = q.prompt_md.replace(/\$[^$]+\$/g, ' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  const base = Math.round(words / T.wordsPerSecond) + (q.kind === 'fill' ? T.baseSecondsFill : T.baseSecondsMcq);
  const total = base + formulas.length * T.formulaSeconds;
  return Math.min(T.fastMaxSeconds, Math.max(T.fastMinSeconds, total));
}

const sec = (v: number) => Math.round(v / 1000);

export function assessSignals(
  questions: SignalQuestion[],
  signals: SubmissionSignals,
  _answers: Record<string, string>,
  results: Record<string, boolean>,
): { flags: Flag[]; suspicion: 0 | 1 | 2 } {
  const T = SIGNAL_THRESHOLDS;
  const flags: Flag[] = [];
  const full = questions.length >= T.minQuestionsForFull;
  let correctTotal = 0;
  let fastCount = 0;

  questions.forEach((q, idx) => {
    if (results[q.id] !== true) return;
    correctTotal += 1;
    const s = signals.questions[q.id];
    if (!s) return;
    const thrMs = fastThresholdSeconds(q) * 1000;
    // Sửa nhiều lần sau khi đã nhìn đủ ngưỡng: học sinh tự suy nghĩ.
    if (s.changes >= 2 && s.viewMs >= thrMs) return;
    const label = `Câu ${idx + 1}`;

    if (s.awayBeforeAnswerMs >= T.awayBeforeAnswerMs) {
      const after = s.lastAnswerAtMs !== undefined ? `, rồi trả lời đúng sau ${sec(s.lastAnswerAtMs)} giây xem câu` : ', rồi trả lời đúng';
      flags.push({
        questionId: q.id,
        code: 'AWAY_THEN_ANSWER',
        detail: `${label}: Rời trang ${sec(s.awayBeforeAnswerMs)} giây${after}`,
      });
    }
    if (q.kind === 'fill' && s.pasted) {
      flags.push({ questionId: q.id, code: 'PASTE', detail: `${label}: Dán chữ vào ô điền đáp án và đúng` });
    }
    if (!full) return;
    if (s.lastAnswerAtMs !== undefined && s.lastAnswerAtMs < thrMs && s.changes <= 1) {
      const quickFix =
        s.changes === 1 &&
        s.firstAnswerAtMs !== undefined &&
        s.lastAnswerAtMs - s.firstAnswerAtMs <= T.quickFixWindowMs;
      if (!quickFix) {
        fastCount += 1;
        flags.push({
          questionId: q.id,
          code: 'FAST_CORRECT',
          detail: `${label}: Trả lời đúng sau ${sec(s.lastAnswerAtMs)} giây (thường cần khoảng ${Math.round(thrMs / 1000)} giây)`,
        });
      }
    }
  });

  if (full && signals.awayCount >= T.manyAwayCount && signals.awayMs >= T.manyAwayMs) {
    flags.push({
      code: 'MANY_AWAY',
      detail: `Rời trang ${signals.awayCount} lần, tổng ${sec(signals.awayMs)} giây`,
    });
  }

  const strong = flags.some((f) => f.code === 'AWAY_THEN_ANSWER' || f.code === 'PASTE');
  const manyFast = fastCount >= T.fastMinCount && fastCount >= T.fastRatio * correctTotal;
  const suspicion: 0 | 1 | 2 = strong || manyFast ? 2 : flags.length > 0 ? 1 : 0;
  return { flags, suspicion };
}
