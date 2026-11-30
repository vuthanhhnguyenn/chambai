import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { usernameToEmail } from "@/lib/auth";
import { createStudent, resetStudentPassword, setStudentActive } from "@/lib/admin/students";
import { adminClient, resetDb } from "./helpers";

const admin = adminClient();

async function login(username: string, password: string) {
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return anon.auth.signInWithPassword({ email: usernameToEmail(username), password });
}

async function idOf(username: string): Promise<string> {
  const { data } = await admin.from("profiles").select("id").eq("username", username).single();
  return data!.id;
}

async function cleanup() {
  for (const u of ["hs_admin_a"]) {
    const { data } = await admin.from("profiles").select("id").eq("username", u).maybeSingle();
    if (data) await admin.auth.admin.deleteUser(data.id);
  }
}

describe("students admin", () => {
  beforeAll(async () => {
    await resetDb();
    await cleanup();
  });
  afterAll(cleanup);

  it("creates a student who can then sign in", async () => {
    expect(await createStudent({ username: "hs_admin_a", displayName: "Bé A", password: "matkhau1" })).toEqual({ ok: true });
    const { error } = await login("hs_admin_a", "matkhau1");
    expect(error).toBeNull();
  });

  it("rejects a duplicate username", async () => {
    const r = await createStudent({ username: "hs_admin_a", displayName: "Khác", password: "matkhau1" });
    expect(r).toEqual({ ok: false, error: "username_taken" });
  });

  it("rejects an invalid username and a weak password", async () => {
    expect(await createStudent({ username: "Ab", displayName: "x", password: "matkhau1" })).toEqual({
      ok: false,
      error: "invalid_username",
    });
    expect(await createStudent({ username: "hs_admin_b", displayName: "x", password: "123" })).toEqual({
      ok: false,
      error: "weak_password",
    });
  });

  it("resets the password", async () => {
    const id = await idOf("hs_admin_a");
    expect(await resetStudentPassword(id, "matkhau2")).toEqual({ ok: true });
    expect((await login("hs_admin_a", "matkhau1")).error).not.toBeNull();
    expect((await login("hs_admin_a", "matkhau2")).error).toBeNull();
  });

  it("blocks sign-in when locked and allows it again when unlocked", async () => {
    const id = await idOf("hs_admin_a");
    await setStudentActive(id, false);
    expect((await login("hs_admin_a", "matkhau2")).error).not.toBeNull();
    const { data } = await admin.from("profiles").select("is_active").eq("id", id).single();
    expect(data!.is_active).toBe(false);

    await setStudentActive(id, true);
    expect((await login("hs_admin_a", "matkhau2")).error).toBeNull();
  });
});
