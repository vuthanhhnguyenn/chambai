import { describe, expect, it } from 'vitest';
import { computeProblemProgress, weekRange, weeklyProgress, type ProblemProgress } from './progress';

const due = new Date('2026-12-01T12:00:00Z');
const now = new Date('2026-11-30T12:00:00Z');
const at = '2026-11-30T10:00:00Z';

describe('computeProblemProgress', () => {
  it('takes the best passed_count among done submissions', () => {
    expect(
      computeProblemProgress(
        [
          { passed_count: 2, status: 'done', created_at: at },
          { passed_count: 3, status: 'done', created_at: at },
        ],
        3,
        due,
        now,
      ),
    ).toMatchObject({ bestPassed: 3, done: true });
  });
  it('compile error counts as attempted but not done', () => {
    expect(
      computeProblemProgress([{ passed_count: 0, status: 'compile_error', created_at: at }], 3, due, now),
    ).toMatchObject({ bestPassed: 0, attempted: true, done: false });
  });
  it('a problem without tests is never done', () => {
    expect(computeProblemProgress([], 0, due, now).done).toBe(false);
  });
  it('superseded alone is not attempted', () => {
    expect(
      computeProblemProgress([{ passed_count: 0, status: 'superseded', created_at: at }], 3, due, now).attempted,
    ).toBe(false);
  });
  it('overdue only when past due and not done', () => {
    const late = new Date('2026-12-02T00:00:00Z');
    expect(computeProblemProgress([], 3, due, late).overdue).toBe(true);
    expect(
      computeProblemProgress([{ passed_count: 3, status: 'done', created_at: at }], 3, due, late).overdue,
    ).toBe(false);
    expect(computeProblemProgress([], 3, due, now).overdue).toBe(false);
  });
});

describe('weekRange', () => {
  it('Sunday 01:00 VN belongs to the week starting Monday 00:00 VN', () => {
    // 2026-12-06 01:00 VN (Chủ nhật) = 2026-12-05T18:00Z
    const r = weekRange(new Date('2026-12-05T18:00:00Z'));
    expect(r.start.toISOString()).toBe('2026-11-29T17:00:00.000Z'); // thứ Hai 30/11 00:00 VN
    expect(r.end.toISOString()).toBe('2026-12-06T16:59:59.999Z'); // CN 6/12 23:59:59.999 VN
  });
  it('Monday 00:30 VN starts a new week', () => {
    // 2026-12-07 00:30 VN = 2026-12-06T17:30Z
    expect(weekRange(new Date('2026-12-06T17:30:00Z')).start.toISOString()).toBe('2026-12-06T17:00:00.000Z');
  });
});

describe('weeklyProgress', () => {
  const item = (dueAt: string, done: boolean): ProblemProgress => ({
    assignmentId: 'a',
    problemId: 'p',
    title: 't',
    dueAt: new Date(dueAt),
    bestPassed: 0,
    total: 1,
    attempted: false,
    done,
    overdue: false,
  });
  it('counts only items due this week', () => {
    const items = [item('2026-12-01T12:00:00Z', true), item('2026-12-02T12:00:00Z', false), item('2026-12-20T12:00:00Z', true)];
    expect(weeklyProgress(items, now)).toEqual({ done: 1, total: 2 });
  });
});
