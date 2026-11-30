import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY!;
const EMAIL_DOMAIN = "test.local";
const TEST_PASSWORD = "test-password-123";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient(): SupabaseClient {
  return createClient(url(), serviceKey(), noSession);
}

export async function createTestUser(
  role: "teacher" | "student",
  username: string,
): Promise<{ id: string; client: SupabaseClient }> {
  const admin = adminClient();
  const email = `${username}@${EMAIL_DOMAIN}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  const id = data.user.id;

  const { error: pErr } = await admin
    .from("profiles")
    .insert({ id, username, display_name: username, role });
  if (pErr) throw new Error(`profile insert failed: ${pErr.message}`);

  const client = createClient(url(), anonKey(), noSession);
  const { error: sErr } = await client.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  if (sErr) throw new Error(`sign in failed: ${sErr.message}`);
  return { id, client };
}

/** Deletes all rows of the public tables and every test user. */
export async function resetDb(): Promise<void> {
  const admin = adminClient();
  const nil = "00000000-0000-0000-0000-000000000000";
  // Children first; most also cascade, but be explicit.
  for (const table of [
    "submission_results",
    "submissions",
    "assignment_students",
    "assignment_problems",
    "assignments",
    "test_cases",
    "problems",
  ]) {
    const { error } = await admin.from(table).delete().neq("id", nil);
    // assignment_* join tables have no "id" column: fall back to cascade from parents.
    if (error && !/column .*id.* does not exist/i.test(error.message)) {
      throw new Error(`resetDb ${table}: ${error.message}`);
    }
  }
  const { error: uErr } = await admin.from("judge_usage").delete().gte("day", "1970-01-01");
  if (uErr) throw new Error(`resetDb judge_usage: ${uErr.message}`);

  // Deleting auth users cascades to profiles (and everything referencing them).
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  for (const u of data?.users ?? []) {
    if (u.email?.endsWith(`@${EMAIL_DOMAIN}`)) await admin.auth.admin.deleteUser(u.id);
  }
}
