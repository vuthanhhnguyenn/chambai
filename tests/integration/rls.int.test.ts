import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestUser, resetDb } from "./helpers";

type U = { id: string; client: SupabaseClient };
const admin = adminClient();
let teacher: U, hsA: U, hsB: U;
let problemId: string, assignmentId: string, submissionId: string;

beforeAll(async () => {
  await resetDb();
  teacher = await createTestUser("teacher", "gv_rls");
  hsA = await createTestUser("student", "hs_a");
  hsB = await createTestUser("student", "hs_b");

  const p = await admin
    .from("problems")
    .insert({
      title: "P1",
      statement_md: "x",
      sample_tests: [{ input: "1 2", output: "3" }],
    })
    .select("id")
    .single();
  problemId = p.data!.id;

  const tc = await admin.from("test_cases").insert([
    { problem_id: problemId, ord: 1, input: "1 2", expected_output: "3", is_sample: true },
    { problem_id: problemId, ord: 2, input: "5 7", expected_output: "12", is_sample: false },
  ]).select("id");
  expect(tc.error).toBeNull();

  const a = await admin.from("assignments").insert({ title: "A1" }).select("id").single();
  assignmentId = a.data!.id;
  await admin.from("assignment_problems").insert({ assignment_id: assignmentId, problem_id: problemId, ord: 1 });
  await admin.from("assignment_students").insert({ assignment_id: assignmentId, student_id: hsA.id });

  const s = await admin
    .from("submissions")
    .insert({
      student_id: hsA.id,
      problem_id: problemId,
      assignment_id: assignmentId,
      language: "cpp",
      source_code: "int main(){}",
      status: "done",
      passed_count: 1,
      total_count: 2,
    })
    .select("id")
    .single();
  submissionId = s.data!.id;
  await admin.from("submission_results").insert({
    submission_id: submissionId,
    test_case_id: tc.data![0].id,
    verdict: "AC",
  });
});

afterAll(async () => {
  await resetDb();
});

describe("RLS", () => {
  it("student cannot read test_cases at all", async () => {
    const { data } = await hsA.client.from("test_cases").select("*");
    expect(data).toEqual([]);
  });

  it("student sees only problems in their assignments", async () => {
    expect((await hsA.client.from("problems").select("id")).data).toHaveLength(1);
    expect((await hsB.client.from("problems").select("id")).data).toHaveLength(0);
  });

  it("student cannot insert submissions directly", async () => {
    const { error } = await hsA.client.from("submissions").insert({
      student_id: hsA.id,
      problem_id: problemId,
      assignment_id: assignmentId,
      language: "cpp",
      source_code: "x",
    });
    expect(error).not.toBeNull();
  });

  it("student reads only own submissions and results", async () => {
    expect((await hsA.client.from("submissions").select("id")).data).toHaveLength(1);
    expect((await hsB.client.from("submissions").select("id")).data).toHaveLength(0);
    expect((await hsA.client.from("submission_results").select("id")).data).toHaveLength(1);
    expect((await hsB.client.from("submission_results").select("id")).data).toHaveLength(0);
  });

  it("student cannot change own role", async () => {
    await hsA.client.from("profiles").update({ role: "teacher" }).eq("id", hsA.id);
    const { data } = await admin.from("profiles").select("role").eq("id", hsA.id).single();
    expect(data!.role).toBe("student");
  });

  it("teacher reads everything", async () => {
    expect((await teacher.client.from("test_cases").select("id")).data).toHaveLength(2);
    expect((await teacher.client.from("submissions").select("id")).data).toHaveLength(1);
    expect((await teacher.client.from("profiles").select("id")).data).toHaveLength(3);
  });
});
