import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { gradeSubmission } from "@/lib/grading/grade-submission";
import { FakeJudge } from "@/lib/judge/fake";
import { QuotaExceededError } from "@/lib/judge";
import type { Judge, RunRequest, RunResult } from "@/lib/judge";
import { createSubmission } from "@/lib/submissions/submit";
import { adminClient, createAssignment, createProblem, createTestUser, resetDb } from "./helpers";

const admin = adminClient();
const judge = new FakeJudge();
let studentId: string;
let problemId: string;
let assignmentId: string;

async function used(): Promise<number> {
  const { data, error } = await admin.rpc("quota_used_today");
  if (error) throw new Error(error.message);
  return data as number;
}
async function setUsed(n: number): Promise<void> {
  await admin.from("judge_usage").delete().gte("day", "1970-01-01");
  const { error } = await admin.rpc("set_quota_exhausted", { p_limit: n });
  if (error) throw new Error(error.message);
}
async function submit(source: string, lang: "cpp" | "python" = "cpp"): Promise<string> {
  const r = await createSubmission({ studentId, problemId, assignmentId, language: lang, source });
  if ("error" in r) throw new Error(r.error);
  return r.id;
}
async function row(id: string) {
  const { data } = await admin.from("submissions").select("*").eq("id", id).single();
  return data!;
}
async function resultCount(id: string): Promise<number> {
  const { count } = await admin
    .from("submission_results")
    .select("id", { count: "exact", head: true })
    .eq("submission_id", id);
  return count ?? 0;
}

beforeAll(async () => {
  process.env.JUDGE_DAILY_LIMIT = "50";
  await resetDb();
  studentId = (await createTestUser("student", "hs_grade")).id;
});
beforeEach(async () => {
  await admin.from("submissions").delete().eq("student_id", studentId);
  await admin.from("judge_usage").delete().gte("day", "1970-01-01");
  await admin.from("assignments").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin.from("problems").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  const p = await createProblem([
    { input: "1", isSample: true },
    { input: "2" },
    { input: "3" },
  ]);
  problemId = p.id;
  assignmentId = await createAssignment(problemId, [studentId]);
});
afterAll(async () => {
  await resetDb();
});

describe("gradeSubmission", () => {
  it("all tests pass → done 3/3, samples expose input/expected/actual, hidden do not", async () => {
    const res = await gradeSubmission(await submit("ok"), { judge });
    expect(res.status).toBe("done");
    expect([res.passed, res.total]).toEqual([3, 3]);
    expect(res.outcome).toBe("all_passed");
    expect(res.message).toBeTruthy();
    expect(res.tests).toHaveLength(3);
    expect(res.tests[0]).toMatchObject({ isSample: true, verdict: "AC", input: "1", expected: "1", actual: "1" });
    for (const t of res.tests.slice(1)) {
      expect(t.isSample).toBe(false);
      expect(t.input).toBeUndefined();
      expect(t.expected).toBeUndefined();
      expect(t.actual).toBeUndefined();
    }
    expect(await used()).toBe(3);
  });

  it("COMPILE_ERROR stops after 1 call, refunds 2", async () => {
    const id = await submit("COMPILE_ERROR");
    const res = await gradeSubmission(id, { judge });
    expect(res.status).toBe("compile_error");
    expect(res.compileOutput).toBe("fake compile error");
    expect(res.outcome).toBe("compile_error");
    expect(await used()).toBe(1);
    expect((await row(id)).compile_output).toBe("fake compile error");
    expect(await resultCount(id)).toBe(0);
  });

  it("Python syntax error treated as compile error", async () => {
    const id = await submit("PY_SYNTAX", "python");
    const res = await gradeSubmission(id, { judge });
    expect(res.status).toBe("compile_error");
    expect(res.compileOutput).toContain("SyntaxError");
    expect(await used()).toBe(1);
  });

  it("not enough quota → stays queued, nothing reserved", async () => {
    await setUsed(49);
    const id = await submit("ok");
    const res = await gradeSubmission(id, { judge });
    expect(res.status).toBe("queued");
    expect(res.message).toBe("Hôm nay máy chấm hết lượt rồi. Bài của em sẽ được chấm vào sáng mai nhé.");
    expect((await row(id)).status).toBe("queued");
    expect(await used()).toBe(49);
  });

  it("QuotaExceededError mid-run → back to queued, quota marked exhausted, results cleared", async () => {
    let calls = 0;
    const flaky: Judge = {
      async run(req: RunRequest): Promise<RunResult> {
        calls++;
        if (calls === 2) throw new QuotaExceededError();
        return judge.run(req);
      },
    };
    const id = await submit("ok");
    const res = await gradeSubmission(id, { judge: flaky });
    expect(res.status).toBe("queued");
    expect(res.tests).toEqual([]);
    expect((await row(id)).status).toBe("queued");
    expect((await row(id)).passed_count).toBe(0);
    expect(await resultCount(id)).toBe(0);
    expect(await used()).toBe(50);
  });

  it("judge system_error → status system_error, unused quota refunded", async () => {
    const broken: Judge = {
      async run(): Promise<RunResult> {
        return { status: "system_error", stdout: "", stderr: "boom" };
      },
    };
    const id = await submit("ok");
    const res = await gradeSubmission(id, { judge: broken });
    expect(res.status).toBe("system_error");
    expect((await row(id)).status).toBe("system_error");
    expect(await used()).toBe(1);
    // A later grade of a system_error submission retries it.
    const again = await gradeSubmission(id, { judge });
    expect(again.status).toBe("done");
  });

  it("attemptNumber counts prior judged submissions for same student/assignment/problem", async () => {
    await gradeSubmission(await submit("CRASH"), { judge });
    await gradeSubmission(await submit("CRASH"), { judge });
    const third = await gradeSubmission(await submit("CRASH"), { judge });
    expect(third.status).toBe("done");
    expect(third.outcome).toBe("many_attempts");
  });

  it("stores actual_output only for samples, truncated to 2048 chars", async () => {
    const { id: pid } = await createProblem([
      { input: "x".repeat(5000), isSample: true },
      { input: "y".repeat(5000) },
    ]);
    const aid = await createAssignment(pid, [studentId]);
    const r = await createSubmission({ studentId, problemId: pid, assignmentId: aid, language: "cpp", source: "ok" });
    if ("error" in r) throw new Error(r.error);
    const res = await gradeSubmission(r.id, { judge });
    expect(res.status).toBe("done");
    const { data } = await admin
      .from("submission_results")
      .select("actual_output, test_cases(is_sample)")
      .eq("submission_id", r.id);
    const sample = data!.find((d) => (d.test_cases as unknown as { is_sample: boolean }).is_sample)!;
    const hidden = data!.find((d) => !(d.test_cases as unknown as { is_sample: boolean }).is_sample)!;
    expect(sample.actual_output).toHaveLength(2048);
    expect(hidden.actual_output).toBeNull();
    expect(res.tests[0].actual).toHaveLength(2048);
  });

  it("new submit supersedes older queued one", async () => {
    const first = await submit("one");
    const second = await submit("two");
    expect((await row(first)).status).toBe("superseded");
    expect((await row(second)).status).toBe("queued");
    expect((await row(second)).total_count).toBe(3);
  });

  it("two concurrent submits never exceed quota and leave at most one non-superseded queued", async () => {
    await setUsed(46); // room for one 3-test grade (49), not for two (52)
    const ids = await Promise.all([submit("a"), submit("b")]);
    await Promise.all(ids.map((id) => gradeSubmission(id, { judge })));
    expect(await used()).toBeLessThanOrEqual(50);
    const { data } = await admin
      .from("submissions")
      .select("status")
      .eq("student_id", studentId)
      .eq("problem_id", problemId)
      .eq("status", "queued");
    expect(data!.length).toBeLessThanOrEqual(1);
    const { data: all } = await admin.from("submissions").select("status").in("id", ids);
    expect(all!.filter((s) => s.status === "queued").length).toBeLessThanOrEqual(1);
  });

  it("superseded submission is not graded", async () => {
    const first = await submit("one");
    await submit("two");
    const res = await gradeSubmission(first, { judge });
    expect(res.status).toBe("superseded");
    expect(await used()).toBe(0);
    expect(await resultCount(first)).toBe(0);
  });

  it("a second grader cannot claim a fresh judging submission (no double charge, no duplicate results)", async () => {
    const id = await submit("ok");
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow: Judge = {
      async run(req: RunRequest): Promise<RunResult> {
        await gate;
        return judge.run(req);
      },
    };
    const first = gradeSubmission(id, { judge: slow });
    // wait until the first grader has claimed it
    for (let i = 0; i < 50 && (await row(id)).status !== "judging"; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect((await row(id)).status).toBe("judging");
    const second = await gradeSubmission(id, { judge });
    expect(second.status).toBe("queued"); // still being judged elsewhere
    expect(await used()).toBe(3); // only the first grader's reservation remains
    release();
    const res = await first;
    expect(res.status).toBe("done");
    expect(await resultCount(id)).toBe(3);
    expect(await used()).toBe(3);
  });

  it("re-claims a stale judging submission", async () => {
    const id = await submit("ok");
    await admin
      .from("submissions")
      .update({ status: "judging", judging_started_at: new Date(Date.now() - 10 * 60_000).toISOString() })
      .eq("id", id);
    const res = await gradeSubmission(id, { judge });
    expect(res.status).toBe("done");
    expect(await resultCount(id)).toBe(3);
  });
});
