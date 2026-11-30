import { beforeEach, describe, expect, it } from "vitest";
import { saveAssignment, vnLocalToIso } from "@/lib/admin/assignments";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createProblem, createTestUser, resetDb } from "./helpers";

const admin = adminClient();
const DUE = "2026-12-20T12:00:00.000Z";

async function visibleProblemIds(client: SupabaseClient): Promise<string[]> {
  const { data, error } = await client.from("problems").select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).map((p) => p.id).sort();
}

describe("saveAssignment", () => {
  let s1: Awaited<ReturnType<typeof createTestUser>>;
  let s2: Awaited<ReturnType<typeof createTestUser>>;
  let p1: string;
  let p2: string;

  beforeEach(async () => {
    await resetDb();
    s1 = await createTestUser("student", "hs_as_1");
    s2 = await createTestUser("student", "hs_as_2");
    p1 = (await createProblem([{ input: "1" }])).id;
    p2 = (await createProblem([{ input: "2" }])).id;
  });

  it("assigned student sees the problems, others do not", async () => {
    await saveAssignment(null, { title: "BTVN buổi 1", dueAt: DUE, problemIds: [p1, p2], studentIds: [s1.id] });
    expect(await visibleProblemIds(s1.client)).toEqual([p1, p2].sort());
    expect(await visibleProblemIds(s2.client)).toEqual([]);
  });

  it("removing a student on edit hides the problems from them", async () => {
    const { id } = await saveAssignment(null, { title: "A", dueAt: DUE, problemIds: [p1], studentIds: [s1.id, s2.id] });
    expect(await visibleProblemIds(s2.client)).toEqual([p1]);
    await saveAssignment(id, { title: "A", dueAt: DUE, problemIds: [p1], studentIds: [s1.id] });
    expect(await visibleProblemIds(s2.client)).toEqual([]);
    expect(await visibleProblemIds(s1.client)).toEqual([p1]);
  });

  it("stores ord following the array order and re-orders on edit", async () => {
    const { id } = await saveAssignment(null, { title: "A", dueAt: DUE, problemIds: [p2, p1], studentIds: [s1.id] });
    const ords = async () => {
      const { data } = await admin.from("assignment_problems").select("problem_id, ord").eq("assignment_id", id).order("ord");
      return (data ?? []).map((r) => [r.problem_id, r.ord]);
    };
    expect(await ords()).toEqual([[p2, 1], [p1, 2]]);
    await saveAssignment(id, { title: "A", dueAt: DUE, problemIds: [p1, p2], studentIds: [s1.id] });
    expect(await ords()).toEqual([[p1, 1], [p2, 2]]);
  });

  it("rejects empty lists", async () => {
    await expect(saveAssignment(null, { title: "A", dueAt: DUE, problemIds: [], studentIds: [s1.id] })).rejects.toThrow();
    await expect(saveAssignment(null, { title: "A", dueAt: DUE, problemIds: [p1], studentIds: [] })).rejects.toThrow();
  });

  it("reads datetime-local as Vietnam time", () => {
    expect(vnLocalToIso("2026-12-20T19:00")).toBe("2026-12-20T12:00:00.000Z");
  });
});
