export type ProblemProgress = {
  assignmentId: string;
  problemId: string;
  title: string;
  dueAt: Date;
  bestPassed: number;
  total: number;
  attempted: boolean;
  done: boolean;
  overdue: boolean;
};

/** Giờ Việt Nam là UTC+7 quanh năm (không có giờ mùa hè). */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function computeProblemProgress(
  rows: { passed_count: number; status: string; created_at: string }[],
  total: number,
  dueAt: Date,
  now: Date,
): Pick<ProblemProgress, 'bestPassed' | 'attempted' | 'done' | 'overdue'> {
  const bestPassed = rows
    .filter((r) => r.status === 'done')
    .reduce((m, r) => Math.max(m, r.passed_count), 0);
  const attempted = rows.some((r) => r.status !== 'superseded');
  const done = total > 0 && bestPassed === total;
  const overdue = now.getTime() > dueAt.getTime() && !done;
  return { bestPassed, attempted, done, overdue };
}

/** Thứ Hai 00:00 đến Chủ nhật 23:59:59.999 theo giờ Asia/Ho_Chi_Minh. */
export function weekRange(now: Date): { start: Date; end: Date } {
  const vn = new Date(now.getTime() + VN_OFFSET_MS); // đọc bằng getUTC* ra giờ VN
  const dayStart = Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate());
  const sinceMonday = (vn.getUTCDay() + 6) % 7; // Thứ Hai = 0
  const mondayVn = dayStart - sinceMonday * DAY_MS;
  const start = new Date(mondayVn - VN_OFFSET_MS);
  const end = new Date(start.getTime() + 7 * DAY_MS - 1);
  return { start, end };
}

export function weeklyProgress(
  items: ProblemProgress[],
  now: Date,
): { done: number; total: number } {
  const { start, end } = weekRange(now);
  const inWeek = items.filter((i) => i.dueAt >= start && i.dueAt <= end);
  return { done: inWeek.filter((i) => i.done).length, total: inWeek.length };
}
