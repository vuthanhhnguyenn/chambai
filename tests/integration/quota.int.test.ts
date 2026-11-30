import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminClient, createTestUser, resetDb } from "./helpers";

const admin = adminClient();
let student: { id: string; client: SupabaseClient };

async function reserve(n: number, limit: number): Promise<boolean> {
  const { data, error } = await admin.rpc("try_reserve_quota", { p_n: n, p_limit: limit });
  if (error) throw new Error(error.message);
  return data as boolean;
}
async function used(): Promise<number> {
  const { data, error } = await admin.rpc("quota_used_today");
  if (error) throw new Error(error.message);
  return data as number;
}
async function refund(n: number): Promise<void> {
  const { error } = await admin.rpc("refund_quota", { p_n: n });
  if (error) throw new Error(error.message);
}

beforeAll(async () => {
  await resetDb();
  student = await createTestUser("student", "hs_quota");
});
beforeEach(async () => {
  await admin.from("judge_usage").delete().gte("day", "1970-01-01");
});
afterAll(async () => {
  await resetDb();
});

describe("quota", () => {
  it("reserves up to the limit and no further", async () => {
    expect(await reserve(3, 5)).toBe(true);
    expect(await reserve(3, 5)).toBe(false);
    expect(await reserve(2, 5)).toBe(true);
    expect(await used()).toBe(5);
  });

  it("p_n above the limit on an empty day returns false and leaves count 0", async () => {
    expect(await reserve(60, 50)).toBe(false);
    expect(await used()).toBe(0);
  });

  it("concurrent reservations never exceed limit", async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => reserve(3, 50)));
    expect(r.filter(Boolean).length).toBe(16);
    expect(await used()).toBe(48);
  });

  it("refund never goes below zero", async () => {
    await reserve(2, 50);
    await refund(10);
    expect(await used()).toBe(0);
  });

  it("set_quota_exhausted fills today's quota", async () => {
    await admin.rpc("set_quota_exhausted", { p_limit: 50 });
    expect(await used()).toBe(50);
    expect(await reserve(1, 50)).toBe(false);
  });

  it("anon/authenticated cannot call quota functions", async () => {
    const { error } = await student.client.rpc("try_reserve_quota", { p_n: 1, p_limit: 50 });
    expect(error).not.toBeNull();
    expect((await student.client.rpc("quota_used_today")).error).not.toBeNull();
    expect((await student.client.rpc("refund_quota", { p_n: 1 })).error).not.toBeNull();
    expect((await student.client.rpc("set_quota_exhausted", { p_limit: 5 })).error).not.toBeNull();
  });
});
