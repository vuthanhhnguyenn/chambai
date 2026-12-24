import { beforeEach, describe, expect, it } from "vitest";
import { deleteProblem, problemInputSchema, saveProblem, type ProblemInput } from "@/lib/admin/problems";
import { adminClient, resetDb } from "./helpers";

const admin = adminClient();

const base = (): ProblemInput => ({
  title: "Cộng hai số",
  statementMd: "Đọc a b, in a+b.",
  languages: ["cpp", "python"],
  timeLimitMs: 1000,
  testVisibility: "sample",
  memoryLimitKb: 262144,
  tests: [
    { input: "1 2", expectedOutput: "3", isSample: true },
    { input: "2 3", expectedOutput: "5", isSample: false },
    { input: "5 5", expectedOutput: "10", isSample: false },
  ],
});

async function row(id: string) {
  const { data } = await admin.from("problems").select("*").eq("id", id).single();
  return data!;
}

beforeEach(resetDb);

describe("saveProblem", () => {
  it("stores tests in order and copies only the sample tests to sample_tests", async () => {
    const { id } = await saveProblem(null, base());
    const p = await row(id);
    expect(p.sample_tests).toEqual([{ input: "1 2", output: "3" }]);
    const { data: tests } = await admin.from("test_cases").select("ord, input").eq("problem_id", id).order("ord");
    expect(tests!.map((t) => [t.ord, t.input])).toEqual([[1, "1 2"], [2, "2 3"], [3, "5 5"]]);
  });

  it("keeps tests_updated_at when only the title changes", async () => {
    const { id } = await saveProblem(null, base());
    const before = (await row(id)).tests_updated_at;
    await new Promise((r) => setTimeout(r, 20));
    await saveProblem(id, { ...base(), title: "Tiêu đề mới" });
    const after = await row(id);
    expect(after.title).toBe("Tiêu đề mới");
    expect(after.tests_updated_at).toBe(before);
  });

  it("bumps tests_updated_at when an output changes", async () => {
    const { id } = await saveProblem(null, base());
    const before = new Date((await row(id)).tests_updated_at).getTime();
    await new Promise((r) => setTimeout(r, 20));
    const input = base();
    input.tests[1].expectedOutput = "6";
    await saveProblem(id, input);
    expect(new Date((await row(id)).tests_updated_at).getTime()).toBeGreaterThan(before);
  });

  it("rejects empty languages", async () => {
    expect(problemInputSchema.safeParse({ ...base(), languages: [] }).success).toBe(false);
    await expect(saveProblem(null, { ...base(), languages: [] })).rejects.toThrow();
  });

  it("deleteProblem removes the problem and its tests", async () => {
    const { id } = await saveProblem(null, base());
    await deleteProblem(id);
    const { count } = await admin.from("test_cases").select("id", { count: "exact", head: true }).eq("problem_id", id);
    expect(count).toBe(0);
  });
});
