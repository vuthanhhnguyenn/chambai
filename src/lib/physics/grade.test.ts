import { describe, expect, it } from 'vitest';
import {
  bestPhysicsSubmission,
  buildPhysicsParentSummary,
  computePhysicsProgress,
  shouldReveal,
  gradePhysicsQuiz,
  isPhysicsAnswerCorrect,
  normalizeFillAnswer,
} from './grade';

describe('normalizeFillAnswer', () => {
  it('trims, lowercases, collapses spaces, and normalizes decimal comma', () => {
    expect(normalizeFillAnswer('  9,8  m/s2 ')).toBe('9.8 m/s2');
    expect(normalizeFillAnswer('10,50')).toBe('10.50');
    expect(normalizeFillAnswer('9.8')).toBe('9.8');
    expect(normalizeFillAnswer('-2,5')).toBe('-2.5');
  });

  it('collapses multiple spaces, tabs, and newlines; handles empty strings', () => {
    expect(normalizeFillAnswer('  a   b\t\nc  ')).toBe('a b c');
    expect(normalizeFillAnswer('')).toBe('');
    expect(normalizeFillAnswer('   \t\n ')).toBe('');
  });

  it('only converts comma between digits and preserves unicode lowercasing', () => {
    expect(normalizeFillAnswer('1, 2')).toBe('1, 2');
    expect(normalizeFillAnswer('  VẬN TỐC  Đều ')).toBe('vận tốc đều');
    expect(normalizeFillAnswer('20 °C')).toBe('20 °c');
  });
});

describe('isPhysicsAnswerCorrect', () => {
  it('grades mcq case-insensitively and handles empty/undefined/whitespace', () => {
    expect(isPhysicsAnswerCorrect({ id: '1', kind: 'mcq', correct_answer: 'B' }, 'b')).toBe(true);
    expect(isPhysicsAnswerCorrect({ id: '1', kind: 'mcq', correct_answer: ' b ' }, ' B ')).toBe(true);
    expect(isPhysicsAnswerCorrect({ id: '1', kind: 'mcq', correct_answer: 'B' }, 'A')).toBe(false);
    expect(isPhysicsAnswerCorrect({ id: '1', kind: 'mcq', correct_answer: 'B' }, '')).toBe(false);
    expect(isPhysicsAnswerCorrect({ id: '1', kind: 'mcq', correct_answer: 'B' }, '   ')).toBe(false);
    expect(isPhysicsAnswerCorrect({ id: '1', kind: 'mcq', correct_answer: 'B' }, undefined)).toBe(false);
  });

  it('grades fill with multiple pipe-separated variants and unicode case-insensitivity', () => {
    const q = { id: '2', kind: 'fill' as const, correct_answer: '9.8 | 9.8 m/s2 | Gia tốc rơi tự do' };
    expect(isPhysicsAnswerCorrect(q, '9,8')).toBe(true);
    expect(isPhysicsAnswerCorrect(q, ' 9,8  M/S2 ')).toBe(true);
    expect(isPhysicsAnswerCorrect(q, 'gia tốc   RƠI TỰ DO')).toBe(true);
    expect(isPhysicsAnswerCorrect(q, '10')).toBe(false);
    expect(isPhysicsAnswerCorrect(q, '')).toBe(false);
    expect(isPhysicsAnswerCorrect(q, '   ')).toBe(false);
    expect(isPhysicsAnswerCorrect(q, undefined)).toBe(false);
    expect(isPhysicsAnswerCorrect({ id: '3', kind: 'fill', correct_answer: ' | ' }, 'a')).toBe(false);
  });

  it('handles numeric equivalence (10.0 == 10, -0 == 0, leading zeros) for pure numbers only', () => {
    const numQ = { id: '4', kind: 'fill' as const, correct_answer: '10' };
    expect(isPhysicsAnswerCorrect(numQ, '10.0')).toBe(true);
    expect(isPhysicsAnswerCorrect(numQ, '10,00')).toBe(true);
    expect(isPhysicsAnswerCorrect(numQ, '010')).toBe(true);

    const zeroQ = { id: '5', kind: 'fill' as const, correct_answer: '0' };
    expect(isPhysicsAnswerCorrect(zeroQ, '-0')).toBe(true);
    expect(isPhysicsAnswerCorrect(zeroQ, '0,0')).toBe(true);

    const negQ = { id: '6', kind: 'fill' as const, correct_answer: '-2.5' };
    expect(isPhysicsAnswerCorrect(negQ, '-2,50')).toBe(true);

    // Non-pure numbers with units fall back to normalized string equality
    const unitQ = { id: '7', kind: 'fill' as const, correct_answer: '10 m/s' };
    expect(isPhysicsAnswerCorrect(unitQ, '10.0 m/s')).toBe(false);
  });
});

describe('gradePhysicsQuiz', () => {
  it('returns per-question results and counts', () => {
    const res = gradePhysicsQuiz(
      [
        { id: 'q1', kind: 'mcq', correct_answer: 'A' },
        { id: 'q2', kind: 'fill', correct_answer: '20' },
        { id: 'q3', kind: 'fill', correct_answer: '5' },
      ],
      { q1: 'A', q2: '20,0', q3: '6' },
    );
    expect(res).toEqual({
      results: { q1: true, q2: true, q3: false },
      correctCount: 2,
      totalCount: 3,
    });
  });

  it('marks missing, empty, and whitespace answers as false', () => {
    const res = gradePhysicsQuiz(
      [
        { id: 'q1', kind: 'mcq', correct_answer: 'A' },
        { id: 'q2', kind: 'fill', correct_answer: '10' },
        { id: 'q3', kind: 'fill', correct_answer: '5' },
      ],
      { q2: '', q3: '   ' },
    );
    expect(res).toEqual({
      results: { q1: false, q2: false, q3: false },
      correctCount: 0,
      totalCount: 3,
    });
  });

  it('handles all-correct, all-wrong, and empty question lists', () => {
    const qs = [
      { id: 'q1', kind: 'mcq' as const, correct_answer: 'C' },
      { id: 'q2', kind: 'fill' as const, correct_answer: '3,5 | ba rưỡi' },
    ];
    expect(gradePhysicsQuiz(qs, { q1: 'c', q2: '3.50' })).toEqual({
      results: { q1: true, q2: true },
      correctCount: 2,
      totalCount: 2,
    });
    expect(gradePhysicsQuiz(qs, { q1: 'A', q2: '4' })).toEqual({
      results: { q1: false, q2: false },
      correctCount: 0,
      totalCount: 2,
    });
    expect(gradePhysicsQuiz([], {})).toEqual({
      results: {},
      correctCount: 0,
      totalCount: 0,
    });
  });
});

describe('computePhysicsProgress & parent summary', () => {
  const due = new Date('2026-12-01T12:00:00Z');
  const beforeDue = new Date('2026-12-01T10:00:00Z');
  const afterDue = new Date('2026-12-02T12:00:00Z');

  it('handles unattempted (rows=[]) before, at, and after due date', () => {
    expect(computePhysicsProgress([], 5, due, beforeDue)).toEqual({
      bestCorrect: 0,
      attempted: false,
      done: false,
      overdue: false,
    });
    expect(computePhysicsProgress([], 5, due, new Date(due.getTime()))).toEqual({
      bestCorrect: 0,
      attempted: false,
      done: false,
      overdue: false,
    });
    expect(computePhysicsProgress([], 5, due, afterDue)).toEqual({
      bestCorrect: 0,
      attempted: false,
      done: false,
      overdue: true,
    });
  });

  it('tracks all-correct on time and past due (never overdue once done)', () => {
    expect(
      computePhysicsProgress([{ correct_count: 5, created_at: '2026-12-01T09:00:00Z' }], 5, due, beforeDue),
    ).toEqual({ bestCorrect: 5, attempted: true, done: true, overdue: false });

    const prog = computePhysicsProgress(
      [
        { correct_count: 3, created_at: '2026-12-01T10:00:00Z' },
        { correct_count: 5, created_at: '2026-12-01T13:00:00Z' },
      ],
      5,
      due,
      afterDue,
    );
    expect(prog).toEqual({ bestCorrect: 5, attempted: true, done: true, overdue: false });
  });

  it('marks partial score as overdue when past due, and total=0 as never done', () => {
    expect(
      computePhysicsProgress([{ correct_count: 3, created_at: '2026-12-01T10:00:00Z' }], 5, due, afterDue),
    ).toEqual({ bestCorrect: 3, attempted: true, done: false, overdue: true });

    expect(computePhysicsProgress([], 0, due, afterDue)).toEqual({
      bestCorrect: 0,
      attempted: false,
      done: false,
      overdue: true,
    });
  });

  it('picks best submission (highest score, earliest tie-break) and returns null for empty', () => {
    expect(bestPhysicsSubmission([])).toBeNull();

    const best = bestPhysicsSubmission([
      { id: 'a', correct_count: 4, created_at: '2026-12-01T11:00:00Z' },
      { id: 'b', correct_count: 4, created_at: '2026-12-01T10:00:00Z' },
      { id: 'c', correct_count: 3, created_at: '2026-12-01T09:00:00Z' },
    ]);
    expect(best?.id).toBe('b');
  });

  it('formats parent summary for unattempted, full/partial, on-time/late', () => {
    expect(
      buildPhysicsParentSummary({
        assignmentTitle: 'BTVN Lý 1',
        bestCorrect: 0,
        total: 5,
        attempted: false,
        bestWasLate: false,
      }),
    ).toBe('BTVN Lý 1: Chưa làm.');

    expect(
      buildPhysicsParentSummary({
        assignmentTitle: 'BTVN Lý 1',
        bestCorrect: 5,
        total: 5,
        attempted: true,
        bestWasLate: false,
      }),
    ).toBe('BTVN Lý 1: Đúng hết 5/5 câu. Nộp đúng hạn.');

    expect(
      buildPhysicsParentSummary({
        assignmentTitle: 'BTVN Lý 1',
        bestCorrect: 5,
        total: 5,
        attempted: true,
        bestWasLate: true,
      }),
    ).toBe('BTVN Lý 1: Đúng hết 5/5 câu. Làm xong sau hạn.');

    expect(
      buildPhysicsParentSummary({
        assignmentTitle: 'BTVN Lý 1',
        bestCorrect: 3,
        total: 5,
        attempted: true,
        bestWasLate: false,
      }),
    ).toBe('BTVN Lý 1: Đúng 3/5 câu. Nộp đúng hạn.');

    expect(
      buildPhysicsParentSummary({
        assignmentTitle: 'BTVN Lý 1',
        bestCorrect: 3,
        total: 5,
        attempted: true,
        bestWasLate: true,
      }),
    ).toBe('BTVN Lý 1: Đúng 3/5 câu. Làm xong sau hạn.');
  });
});

describe('shouldReveal', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const before = new Date('2026-12-02T10:00:00Z');
  const after = new Date('2026-11-30T10:00:00Z');
  const base = { correctCount: 2, totalCount: 5, attemptsUsed: 1, maxAttempts: 3, dueAt: before, now };

  it('after_submit luôn hiện', () => {
    expect(shouldReveal('after_submit', base)).toBe(true);
  });
  it('never không bao giờ hiện, kể cả đúng hết', () => {
    expect(shouldReveal('never', { ...base, correctCount: 5 })).toBe(false);
    expect(shouldReveal('never', { ...base, dueAt: after })).toBe(false);
  });
  it('after_attempts: chưa đủ điều kiện thì ẩn', () => {
    expect(shouldReveal('after_attempts', base)).toBe(false);
  });
  it('after_attempts: đúng hết thì hiện', () => {
    expect(shouldReveal('after_attempts', { ...base, correctCount: 5 })).toBe(true);
  });
  it('after_attempts: hết lượt thì hiện', () => {
    expect(shouldReveal('after_attempts', { ...base, attemptsUsed: 3 })).toBe(true);
  });
  it('after_attempts: maxAttempts null và chưa đúng hết thì ẩn', () => {
    expect(shouldReveal('after_attempts', { ...base, maxAttempts: null, attemptsUsed: 50 })).toBe(false);
  });
  it('after_due: trước hạn ẩn dù đúng hết hoặc hết lượt', () => {
    expect(shouldReveal('after_due', { ...base, correctCount: 5, attemptsUsed: 3 })).toBe(false);
  });
  it('after_due: sau hạn thì hiện', () => {
    expect(shouldReveal('after_due', { ...base, dueAt: after })).toBe(true);
  });
  it('after_due: không có hạn thì như after_attempts', () => {
    expect(shouldReveal('after_due', { ...base, dueAt: null })).toBe(false);
    expect(shouldReveal('after_due', { ...base, dueAt: null, correctCount: 5 })).toBe(true);
    expect(shouldReveal('after_due', { ...base, dueAt: null, attemptsUsed: 3 })).toBe(true);
  });
});
