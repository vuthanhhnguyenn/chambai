export type PhysicsQuestionKind = 'mcq' | 'fill';

export type PhysicsOption = {
  id: string;
  text: string;
};

export type GradableQuestion = {
  id: string;
  kind: PhysicsQuestionKind;
  correct_answer: string;
};

const PURE_NUMBER_RE = /^-?\d+(?:[.,]\d+)?$/;

export function normalizeFillAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ');
}

function isFillMatch(expectedVariant: string, actualRaw: string): boolean {
  const expected = normalizeFillAnswer(expectedVariant);
  const actual = normalizeFillAnswer(actualRaw);
  if (!expected || !actual) return false;
  if (expected === actual) return true;
  if (PURE_NUMBER_RE.test(expected) && PURE_NUMBER_RE.test(actual)) {
    const eNum = Number(expected);
    const aNum = Number(actual);
    return Number.isFinite(eNum) && Number.isFinite(aNum) && eNum === aNum;
  }
  return false;
}

export function isPhysicsAnswerCorrect(question: GradableQuestion, userAnswer: string | undefined): boolean {
  const raw = (userAnswer ?? '').trim();
  if (!raw) return false;
  if (question.kind === 'mcq') {
    return raw.toUpperCase() === question.correct_answer.trim().toUpperCase();
  }
  const variants = question.correct_answer.split('|').map((v) => v.trim()).filter(Boolean);
  return variants.some((variant) => isFillMatch(variant, raw));
}

export function gradePhysicsQuiz(
  questions: GradableQuestion[],
  answers: Record<string, string>,
): { results: Record<string, boolean>; correctCount: number; totalCount: number } {
  const results: Record<string, boolean> = {};
  let correctCount = 0;
  for (const q of questions) {
    const ok = isPhysicsAnswerCorrect(q, answers[q.id]);
    results[q.id] = ok;
    if (ok) correctCount += 1;
  }
  return { results, correctCount, totalCount: questions.length };
}

export type PhysicsProgress = {
  assignmentId: string;
  quizId: string;
  title: string;
  dueAt: Date;
  bestCorrect: number;
  total: number;
  attempted: boolean;
  done: boolean;
  overdue: boolean;
};

export function computePhysicsProgress(
  rows: { correct_count: number; created_at: string }[],
  total: number,
  dueAt: Date,
  now: Date,
): Pick<PhysicsProgress, 'bestCorrect' | 'attempted' | 'done' | 'overdue'> {
  const bestCorrect = rows.reduce((m, r) => Math.max(m, r.correct_count), 0);
  const attempted = rows.length > 0;
  const done = total > 0 && bestCorrect === total;
  const overdue = now.getTime() > dueAt.getTime() && !done;
  return { bestCorrect, attempted, done, overdue };
}

export function bestPhysicsSubmission<T extends { correct_count: number; created_at: string }>(
  rows: T[],
): T | null {
  let best: T | null = null;
  for (const r of rows) {
    if (
      best === null ||
      r.correct_count > best.correct_count ||
      (r.correct_count === best.correct_count && r.created_at < best.created_at)
    ) {
      best = r;
    }
  }
  return best;
}

export function buildPhysicsParentSummary(i: {
  assignmentTitle: string;
  bestCorrect: number;
  total: number;
  attempted: boolean;
  bestWasLate: boolean;
}): string {
  if (!i.attempted) {
    return `${i.assignmentTitle}: Chưa làm.`;
  }
  const status =
    i.total > 0 && i.bestCorrect === i.total
      ? `Đúng hết ${i.bestCorrect}/${i.total} câu`
      : `Đúng ${i.bestCorrect}/${i.total} câu`;
  const timing = i.bestWasLate ? ' Làm xong sau hạn.' : ' Nộp đúng hạn.';
  return `${i.assignmentTitle}: ${status}.${timing}`;
}
