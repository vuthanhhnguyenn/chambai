import { describe, expect, it } from 'vitest';
import {
  assessSignals,
  fastThresholdSeconds,
  sanitizeSignals,
  type QuestionSignals,
  type SignalQuestion,
  type SubmissionSignals,
} from './signals';

function qs(n: number, over: Partial<SignalQuestion> = {}): SignalQuestion[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `q${i + 1}`,
    kind: 'mcq' as const,
    prompt_md: 'Một vật chuyển động thẳng đều với vận tốc không đổi trong suốt thời gian khảo sát, hỏi quãng đường vật đi được sau một khoảng thời gian cho trước là bao nhiêu?',
    min_seconds: null,
    ...over,
  }));
}

const normal = (o: Partial<QuestionSignals> = {}): QuestionSignals => ({
  viewMs: 40000,
  firstAnswerAtMs: 30000,
  lastAnswerAtMs: 30000,
  changes: 0,
  awayCount: 0,
  awayMs: 0,
  awayBeforeAnswerMs: 0,
  pasted: false,
  ...o,
});

function sig(questions: SignalQuestion[], per: Record<string, QuestionSignals>, o: Partial<SubmissionSignals> = {}): SubmissionSignals {
  return { questions: per, totalMs: 100000, awayCount: 0, awayMs: 0, userAgentMobile: false, partial: false, ...o };
}

const allOk = (qsList: SignalQuestion[]) => Object.fromEntries(qsList.map((q) => [q.id, true]));

describe('assessSignals', () => {
  it('học sinh làm bình thường thì 0', () => {
    const q = qs(4);
    const s = sig(q, Object.fromEntries(q.map((x) => [x.id, normal()])));
    expect(assessSignals(q, s, {}, allOk(q))).toEqual({ flags: [], suspicion: 0 });
  });

  it('bấm nhầm rồi sửa trong 2 giây thì không cờ', () => {
    const q = qs(4);
    const per = Object.fromEntries(q.map((x) => [x.id, normal()]));
    per.q1 = normal({ viewMs: 4000, firstAnswerAtMs: 1000, lastAnswerAtMs: 3000, changes: 1 });
    const r = assessSignals(q, sig(q, per), {}, allOk(q));
    expect(r.flags).toEqual([]);
    expect(r.suspicion).toBe(0);
  });

  it('sửa nhiều lần sau khi đã nhìn đủ ngưỡng thì không cờ', () => {
    const q = qs(4);
    const per = Object.fromEntries(q.map((x) => [x.id, normal()]));
    per.q1 = normal({ viewMs: 30000, firstAnswerAtMs: 2000, lastAnswerAtMs: 2500, changes: 3, awayBeforeAnswerMs: 20000 });
    expect(assessSignals(q, sig(q, per), {}, allOk(q)).flags).toEqual([]);
  });

  it('rời trang 2 giây (đã bị lọc ở client) thì không cờ', () => {
    const q = qs(4);
    const per = Object.fromEntries(q.map((x) => [x.id, normal({ awayBeforeAnswerMs: 2000 })]));
    expect(assessSignals(q, sig(q, per), {}, allOk(q)).suspicion).toBe(0);
  });

  it('rời 45 giây rồi đúng ngay thì AWAY_THEN_ANSWER, mức 2', () => {
    const q = qs(4);
    const per = Object.fromEntries(q.map((x) => [x.id, normal()]));
    per.q2 = normal({ lastAnswerAtMs: 2000, awayBeforeAnswerMs: 45000, awayCount: 1, awayMs: 45000 });
    const r = assessSignals(q, sig(q, per), {}, allOk(q));
    expect(r.flags.some((f) => f.code === 'AWAY_THEN_ANSWER' && f.questionId === 'q2')).toBe(true);
    expect(r.suspicion).toBe(2);
  });

  it('dán chữ vào câu điền đúng thì PASTE, mức 2', () => {
    const q = qs(3, { kind: 'fill' });
    const per = Object.fromEntries(q.map((x) => [x.id, normal()]));
    per.q1 = normal({ pasted: true });
    const r = assessSignals(q, sig(q, per), {}, allOk(q));
    expect(r.flags.map((f) => f.code)).toContain('PASTE');
    expect(r.suspicion).toBe(2);
  });

  it('nhanh nhưng sai thì không cờ', () => {
    const q = qs(4);
    const per = Object.fromEntries(q.map((x) => [x.id, normal({ lastAnswerAtMs: 500, firstAnswerAtMs: 500 })]));
    const results = Object.fromEntries(q.map((x) => [x.id, false]));
    expect(assessSignals(q, sig(q, per), {}, results)).toEqual({ flags: [], suspicion: 0 });
  });

  it('nhanh và đúng ở một câu thì mức 1, từ 3 câu và >= 40% thì mức 2', () => {
    const q = qs(5);
    const fast = normal({ lastAnswerAtMs: 500, firstAnswerAtMs: 500 });
    const one = Object.fromEntries(q.map((x) => [x.id, normal()]));
    one.q1 = fast;
    expect(assessSignals(q, sig(q, one), {}, allOk(q)).suspicion).toBe(1);
    const three = { ...one, q2: fast, q3: fast };
    expect(assessSignals(q, sig(q, three), {}, allOk(q)).suspicion).toBe(2);
  });

  it('signals rác hoặc thiếu thì 0 và không ném lỗi', () => {
    const q = qs(4);
    for (const raw of [null, undefined, 'abc', 42, { questions: 'x' }, { questions: { q1: { viewMs: -5 } }, totalMs: 'a' }]) {
      const s = sanitizeSignals(raw, q.map((x) => x.id));
      expect(() => assessSignals(q, s, {}, allOk(q))).not.toThrow();
      expect(assessSignals(q, s, {}, allOk(q)).suspicion).toBe(0);
    }
    const clean = sanitizeSignals({ questions: { q1: normal(), zzz: normal() } }, ['q1']);
    expect(Object.keys(clean.questions)).toEqual(['q1']);
  });

  it('câu có min_seconds thì dùng ngưỡng đó', () => {
    const q = qs(4);
    q[0].min_seconds = 60;
    expect(fastThresholdSeconds(q[0])).toBe(60);
    const per = Object.fromEntries(q.map((x) => [x.id, normal()]));
    per.q1 = normal({ lastAnswerAtMs: 30000, firstAnswerAtMs: 30000 });
    const r = assessSignals(q, sig(q, per), {}, allOk(q));
    expect(r.flags.some((f) => f.code === 'FAST_CORRECT' && f.questionId === 'q1')).toBe(true);
  });

  it('đề 2 câu nhanh thì không cờ', () => {
    const q = qs(2);
    const fast = normal({ lastAnswerAtMs: 300, firstAnswerAtMs: 300 });
    const s = sig(q, { q1: fast, q2: fast }, { awayCount: 5, awayMs: 120000 });
    expect(assessSignals(q, s, {}, allOk(q))).toEqual({ flags: [], suspicion: 0 });
  });
});
