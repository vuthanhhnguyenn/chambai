import { describe, expect, it, vi } from 'vitest';
import { handleJudgeQueued, TIME_BUDGET_MS } from './judge-queued';

const base = (over: Record<string, unknown> = {}) => ({
  secret: 's3cret',
  listCandidates: async () => ['a', 'b', 'c'],
  countQueued: async () => 0,
  grade: async () => ({ status: 'done' as const }),
  ...over,
});

describe('handleJudgeQueued', () => {
  it('401 for missing / wrong bearer', async () => {
    for (const h of [null, '', 'Bearer nope', 's3cret', 'Bearer s3cret ']) {
      expect((await handleJudgeQueued(h, base())).status).toBe(401);
    }
  });

  it('401 when CRON_SECRET unset or empty, even for "Bearer "', async () => {
    for (const secret of [undefined, '']) {
      for (const h of ['Bearer ', 'Bearer undefined', null]) {
        expect((await handleJudgeQueued(h, base({ secret }))).status).toBe(401);
      }
    }
  });

  it('grades oldest first and stops at the first queued result', async () => {
    const order: string[] = [];
    const grade = vi.fn(async (id: string) => {
      order.push(id);
      return { status: id === 'c' ? ('queued' as const) : ('done' as const) };
    });
    const res = await handleJudgeQueued('Bearer s3cret', base({ grade, countQueued: async () => 1 }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ graded: 2, remainingQueued: 1 });
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('stops immediately when the first is out of quota', async () => {
    const grade = vi.fn(async () => ({ status: 'queued' as const }));
    const res = await handleJudgeQueued('Bearer s3cret', base({ grade, countQueued: async () => 3 }));
    expect(await res.json()).toEqual({ graded: 0, remainingQueued: 3 });
    expect(grade).toHaveBeenCalledTimes(1);
  });

  it('counts system_error results as graded attempts and continues', async () => {
    const grade = vi.fn(async () => ({ status: 'system_error' as const }));
    const res = await handleJudgeQueued('Bearer s3cret', base({ grade }));
    expect((await res.json()).graded).toBe(3);
  });

  it('passes a stale cutoff 10 minutes before now', async () => {
    const listCandidates = vi.fn(async () => []);
    await handleJudgeQueued('Bearer s3cret', base({ listCandidates, now: () => 1_000_000_000_000 }));
    expect(listCandidates).toHaveBeenCalledWith(new Date(1_000_000_000_000 - 600_000).toISOString());
  });

  it('stops starting new submissions after the time budget', async () => {
    let t = 0;
    const grade = vi.fn(async () => {
      t += TIME_BUDGET_MS / 2;
      return { status: 'done' as const };
    });
    const res = await handleJudgeQueued('Bearer s3cret', base({ grade, now: () => t }));
    expect(await res.json()).toMatchObject({ graded: 2 });
    expect(grade).toHaveBeenCalledTimes(2);
  });
});
