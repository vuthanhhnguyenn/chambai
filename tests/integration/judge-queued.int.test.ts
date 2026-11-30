import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handleJudgeQueued } from "@/lib/grading/judge-queued";
import { FakeJudge } from "@/lib/judge/fake";
import { createSubmission } from "@/lib/submissions/submit";
import { adminClient, createAssignment, createProblem, createTestUser, resetDb } from "./helpers";

const admin = adminClient();
const judge = new FakeJudge();
const SECRET = "test-cron-secret";
const AUTH = `Bearer ${SECRET}`;
let studentId: string;
let problemId: string;
let assignmentId: string;

async function submit(minutesAgo: number): Promise<string> {
  const r = await createSubmission({ studentId, problemId, assignmentId, language: "cpp", source: "ok" });
  if ("error" in r) throw new Error(r.error);
  const created_at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  await admin.from("submissions").update({ created_at }).eq("id", r.id);
  return r.id;
}
async function status(id: string): Promise<string> {
  const { data } = await admin.from("submissions").select("status").eq("id", id).single();
  return data!.status as string;
}
async function run(auth: string | null) {
  const res = await handleJudgeQueued(auth, { judge, secret: SECRET });
  return { status: res.status, body: await res.json() };
}

beforeAll(async () => {
  await resetDb();
  studentId = (await createTestUser("student", "hs_cron")).id;
});
beforeEach(async () => {
  process.env.JUDGE_DAILY_LIMIT = "50";
  await admin.from("submissions").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin.from("judge_usage").delete().gte("day", "1970-01-01");
  await admin.from("assignments").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin.from("problems").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  problemId = (await createProblem([{ input: "1", isSample: true }, { input: "2" }, { input: "3" }])).id;
  assignmentId = await createAssignment(problemId, [studentId]);
});
afterAll(async () => {
  await resetDb();
});

describe("GET /api/judge-queued (handleJudgeQueued)", () => {
  it("401 without correct bearer", async () => {
    expect((await run(null)).status).toBe(401);
    expect((await run("Bearer wrong")).status).toBe(401);
    expect((await run(SECRET)).status).toBe(401);
  });

  it("grades oldest first and stops when quota runs out", async () => {
    process.env.JUDGE_DAILY_LIMIT = "7";
    const oldest = await submit(30);
    const middle = await submit(20);
    const newest = await submit(10);
    const r = await run(AUTH);
    expect(r).toEqual({ status: 200, body: { graded: 2, remainingQueued: 1 } });
    expect(await status(oldest)).toBe("done");
    expect(await status(middle)).toBe("done");
    expect(await status(newest)).toBe("queued");
  });

  it("retries system_error and stale judging (>10 min)", async () => {
    const errId = await submit(30);
    const staleId = await submit(20);
    const freshId = await submit(1);
    await admin.from("submissions").update({ status: "system_error" }).eq("id", errId);
    await admin
      .from("submissions")
      .update({ status: "judging", judging_started_at: new Date(Date.now() - 20 * 60_000).toISOString() })
      .eq("id", staleId);
    await admin
      .from("submissions")
      .update({ status: "judging", judging_started_at: new Date().toISOString() })
      .eq("id", freshId);
    const r = await run(AUTH);
    expect(r.body.graded).toBe(2);
    expect(await status(errId)).toBe("done");
    expect(await status(staleId)).toBe("done");
    expect(await status(freshId)).toBe("judging"); // too recent, not selected
  });

  it("skips superseded", async () => {
    const id = await submit(30);
    await admin.from("submissions").update({ status: "superseded" }).eq("id", id);
    const r = await run(AUTH);
    expect(r).toEqual({ status: 200, body: { graded: 0, remainingQueued: 0 } });
    expect(await status(id)).toBe("superseded");
  });
});
