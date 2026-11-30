import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Profile } from "@/lib/auth";
import { FakeJudge } from "@/lib/judge/fake";
import { handleRun, handleSubmit } from "@/lib/submissions/handlers";
import { adminClient, createAssignment, createProblem, createTestUser, resetDb } from "./helpers";

const admin = adminClient();
const judge = new FakeJudge();
let student: Profile;
let other: Profile;
let teacher: Profile;
let problemId: string;
let assignmentId: string;

function profile(id: string, username: string, role: "student" | "teacher"): Profile {
  return { id, username, display_name: username, role, is_active: true };
}
async function json(res: Response) {
  return { status: res.status, body: await res.json() };
}

beforeAll(async () => {
  process.env.JUDGE_DAILY_LIMIT = "50";
  process.env.RUN_RESERVE = "10";
  await resetDb();
  student = profile((await createTestUser("student", "hs_route")).id, "hs_route", "student");
  other = profile((await createTestUser("student", "hs_other")).id, "hs_other", "student");
  teacher = profile((await createTestUser("teacher", "gv_route")).id, "gv_route", "teacher");
});
beforeEach(async () => {
  await admin.from("judge_usage").delete().gte("day", "1970-01-01");
  await admin.from("submissions").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin.from("assignments").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin.from("problems").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  problemId = (await createProblem([{ input: "1", isSample: true }, { input: "2" }])).id;
  assignmentId = await createAssignment(problemId, [student.id]);
});
afterAll(async () => {
  await resetDb();
});

const body = (over: Record<string, unknown> = {}) => ({
  problemId,
  assignmentId,
  language: "cpp",
  source: "ok",
  ...over,
});

describe("POST /api/submit (handleSubmit)", () => {
  it("grades a valid submission", async () => {
    const r = await json(await handleSubmit(student, body(), { judge }));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "done", passed: 2, total: 2 });
  });

  it("rejects empty source → 400 empty", async () => {
    const r = await json(await handleSubmit(student, body({ source: "   " }), { judge }));
    expect(r).toEqual({ status: 400, body: { error: "empty", message: "Em chưa viết code nào." } });
  });

  it("rejects 70 KB source → 400 too_large", async () => {
    const r = await json(await handleSubmit(student, body({ source: "a".repeat(70 * 1024) }), { judge }));
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ error: "too_large", message: "Code dài quá rồi (tối đa 64 KB)." });
  });

  it("rejects a language the problem does not allow → 400 language_not_allowed", async () => {
    const p = await createProblem([{ input: "1" }], { languages: ["python"] });
    const a = await createAssignment(p.id, [student.id]);
    const r = await json(
      await handleSubmit(student, body({ problemId: p.id, assignmentId: a, language: "cpp" }), { judge }),
    );
    expect(r.body.error).toBe("language_not_allowed");
  });

  it("rejects problem with zero tests → 400 no_tests", async () => {
    const p = await createProblem([]);
    const a = await createAssignment(p.id, [student.id]);
    const r = await json(await handleSubmit(student, body({ problemId: p.id, assignmentId: a }), { judge }));
    expect(r).toEqual({
      status: 400,
      body: { error: "no_tests", message: "Bài này chưa có test, em báo thầy nhé." },
    });
    const { count } = await admin.from("submissions").select("id", { count: "exact", head: true });
    expect(count).toBe(0);
  });

  it("rejects student not in assignment → 400 not_assigned", async () => {
    const r = await json(await handleSubmit(other, body(), { judge }));
    expect(r).toEqual({
      status: 400,
      body: { error: "not_assigned", message: "Bài này chưa được giao cho em." },
    });
  });

  it("rejects a student who sends no assignmentId → 400 not_assigned", async () => {
    const r = await json(await handleSubmit(student, body({ assignmentId: null }), { judge }));
    expect(r.body.error).toBe("not_assigned");
  });

  it("teacher may submit with assignmentId null", async () => {
    const r = await json(await handleSubmit(teacher, body({ assignmentId: null }), { judge }));
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("done");
  });

  it("rejects a malformed body → 400", async () => {
    const r = await json(await handleSubmit(student, { nope: 1 }, { judge }));
    expect(r.status).toBe(400);
  });
});

describe("POST /api/run (handleRun)", () => {
  const run = (over: Record<string, unknown> = {}) => ({
    problemId,
    language: "cpp",
    source: "ok",
    stdin: "hello",
    ...over,
  });

  it("returns the run result and uses 1 quota", async () => {
    const r = await json(await handleRun(student, run(), { judge }));
    expect(r.status).toBe(200);
    expect(r.body.result).toMatchObject({ status: "ok", stdout: "hello" });
    const { data } = await admin.rpc("quota_used_today");
    expect(data).toBe(1);
  });

  it("returns 429 run_quota when remaining <= RUN_RESERVE", async () => {
    await admin.rpc("set_quota_exhausted", { p_limit: 40 }); // remaining 10
    const r = await json(await handleRun(student, run(), { judge }));
    expect(r).toEqual({
      status: 429,
      body: { error: "run_quota", message: "Hôm nay hết lượt chạy thử, em vẫn nộp bài được nhé." },
    });
    const { data } = await admin.rpc("quota_used_today");
    expect(data).toBe(40);
  });

  it("still runs when remaining is RUN_RESERVE + 1", async () => {
    await admin.rpc("set_quota_exhausted", { p_limit: 39 });
    const r = await json(await handleRun(student, run(), { judge }));
    expect(r.status).toBe(200);
  });
});
