export type SummaryProblem = {
  title: string;
  bestPassed: number;
  total: number;
  attempted: boolean;
  bestWasLate: boolean;
};

/** Dòng tóm tắt BTVN để dán vào báo cáo phụ huynh. */
export function buildParentSummary(i: { assignmentTitle: string; problems: SummaryProblem[] }): string {
  const { problems } = i;
  const full = problems.filter((p) => p.attempted && p.total > 0 && p.bestPassed === p.total);
  const partial = problems.filter((p) => p.attempted && !(p.total > 0 && p.bestPassed === p.total));
  const notDone = problems.filter((p) => !p.attempted);

  let s = `${i.assignmentTitle}: ${full.length}/${problems.length} bài đúng hết`;
  for (const p of partial) s += `, 1 bài đúng ${p.bestPassed}/${p.total} test`;
  if (notDone.length > 0) s += `, ${notDone.length} bài chưa làm`;
  s += '.';

  if (problems.some((p) => p.attempted)) {
    const late = problems.filter((p) => p.bestWasLate);
    s += late.length === 0 ? ' Nộp đúng hạn.' : ` Bài ${late.map((p) => `"${p.title}"`).join(', ')} làm xong sau hạn.`;
  }
  return s;
}

/**
 * Lần nộp tốt nhất: nhiều test đúng nhất; bằng nhau thì lấy lần sớm nhất. Bỏ qua `superseded`.
 * `bestWasLate`: lần đó nộp sau hạn (so created_at với due_at hiện tại).
 */
export function bestSubmission<T extends { passed_count: number; status: string; created_at: string }>(
  rows: T[],
): T | null {
  let best: T | null = null;
  for (const r of rows) {
    if (r.status === 'superseded') continue;
    if (
      best === null ||
      r.passed_count > best.passed_count ||
      (r.passed_count === best.passed_count && r.created_at < best.created_at)
    ) {
      best = r;
    }
  }
  return best;
}

export function isLate(createdAt: string, dueAt: string | null): boolean {
  return dueAt !== null && new Date(createdAt).getTime() > new Date(dueAt).getTime();
}
