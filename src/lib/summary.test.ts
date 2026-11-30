import { describe, expect, it } from 'vitest';
import { bestSubmission, buildParentSummary, isLate } from './summary';

const p = (title: string, bestPassed: number, total: number, attempted = true, bestWasLate = false) => ({
  title,
  bestPassed,
  total,
  attempted,
  bestWasLate,
});

describe('buildParentSummary', () => {
  it('mixes full and partial problems, on time', () => {
    expect(
      buildParentSummary({
        assignmentTitle: 'BTVN buổi 3',
        problems: [p('A', 3, 3), p('B', 3, 3), p('C', 3, 3), p('Chia lấy dư', 2, 3)],
      }),
    ).toBe('BTVN buổi 3: 3/4 bài đúng hết, 1 bài đúng 2/3 test. Nộp đúng hạn.');
  });

  it('reports unattempted and late problems', () => {
    expect(
      buildParentSummary({
        assignmentTitle: 'BTVN buổi 4',
        problems: [p('Chia lấy dư', 3, 3, true, true), p('Số chẵn lẻ', 0, 2, false)],
      }),
    ).toBe('BTVN buổi 4: 1/2 bài đúng hết, 1 bài chưa làm. Bài "Chia lấy dư" làm xong sau hạn.');
  });

  it('says nothing about the deadline when nothing was attempted', () => {
    expect(buildParentSummary({ assignmentTitle: 'BTVN buổi 5', problems: [p('A', 0, 2, false), p('B', 0, 2, false)] })).toBe(
      'BTVN buổi 5: 0/2 bài đúng hết, 2 bài chưa làm.',
    );
  });

  it('lists every late problem', () => {
    expect(
      buildParentSummary({
        assignmentTitle: 'X',
        problems: [p('A', 1, 1, true, true), p('B', 1, 1, true, true)],
      }),
    ).toBe('X: 2/2 bài đúng hết. Bài "A", "B" làm xong sau hạn.');
  });
});

describe('bestSubmission', () => {
  const r = (passed_count: number, created_at: string, status = 'done') => ({ passed_count, created_at, status });
  it('prefers the most passed, then the earliest, and ignores superseded', () => {
    const a = r(2, '2026-12-01T10:00:00Z');
    const b = r(3, '2026-12-01T12:00:00Z');
    const c = r(3, '2026-12-01T11:00:00Z');
    const d = r(3, '2026-12-01T09:00:00Z', 'superseded');
    expect(bestSubmission([a, b, c, d])).toBe(c);
    expect(bestSubmission([d])).toBeNull();
  });
});

describe('isLate', () => {
  it('compares against the due date', () => {
    expect(isLate('2026-12-02T00:00:00Z', '2026-12-01T00:00:00Z')).toBe(true);
    expect(isLate('2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')).toBe(false);
    expect(isLate('2026-12-02T00:00:00Z', null)).toBe(false);
  });
});
