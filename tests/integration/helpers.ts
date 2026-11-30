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

/** Problem with the given tests (ord from 1). Output equals input so FakeJudge passes by default. */
export async function createProblem(
  tests: { input: string; expected?: string; isSample?: boolean }[],
  opts: { languages?: string[] } = {},
): Promise<{ id: string; testIds: string[] }> {
  const admin = adminClient();
  const { data: p, error } = await admin
    .from("problems")
    .insert({ title: "P", languages: opts.languages ?? ["cpp", "python"] })
    .select("id")
    .single();
  if (error || !p) throw new Error(`createProblem failed: ${error?.message}`);
  const testIds: string[] = [];
  for (const [i, t] of tests.entries()) {
    const { data, error: tErr } = await admin
      .from("test_cases")
      .insert({
        problem_id: p.id,
        ord: i + 1,
        input: t.input,
        expected_output: t.expected ?? t.input,
        is_sample: t.isSample ?? false,
      })
      .select("id")
      .single();
    if (tErr || !data) throw new Error(`createTest failed: ${tErr?.message}`);
    testIds.push(data.id);
  }
  return { id: p.id, testIds };
}

/** Assignment containing the problem, given to the listed students. */
export async function createAssignment(
  problemId: string,
  studentIds: string[],
  dueAt: string | null = null,
): Promise<string> {
  const admin = adminClient();
  const { data, error } = await admin
    .from("assignments")
    .insert({ title: "A", due_at: dueAt })
    .select("id")
    .single();
  if (error || !data) throw new Error(`createAssignment failed: ${error?.message}`);
  const { error: e1 } = await admin
    .from("assignment_problems")
    .insert({ assignment_id: data.id, problem_id: problemId, ord: 1 });
  if (e1) throw new Error(e1.message);
  if (studentIds.length > 0) {
    const { error: e2 } = await admin
      .from("assignment_students")
      .insert(studentIds.map((student_id) => ({ assignment_id: data.id, student_id })));
    if (e2) throw new Error(e2.message);
  }
  return data.id;
}
