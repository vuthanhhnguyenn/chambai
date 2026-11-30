import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { weekRange } from "../../src/lib/progress";

export const E2E_STATE = "tests/e2e/.state.json";
export const STUDENT = { username: "hs_e2e", password: "matkhau123" };

/** Tạo giáo viên, học sinh hs_e2e, bài "Echo" (2 test, 1 test mẫu) và giao bài. Chạy lại được. */
export default async function globalSetup(): Promise<void> {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const domain = process.env.STUDENT_EMAIL_DOMAIN || "hocsinh.local";
  const must = <T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
    if (r.error || r.data == null) throw new Error(`e2e setup: ${what}: ${r.error?.message}`);
    return r.data as NonNullable<T>;
  };

  // Dọn lần chạy trước (xóa user kéo theo profile và bài nộp).
  const { data: users } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  for (const u of users?.users ?? []) {
    if (u.email === `${STUDENT.username}@${domain}` || u.email === `gv_e2e@${domain}`) {
      await admin.auth.admin.deleteUser(u.id);
    }
  }
  await admin.from("assignments").delete().eq("title", "E2E");
  await admin.from("problems").delete().eq("title", "Echo");
  await admin.from("judge_usage").delete().gte("day", "1970-01-01");

  async function makeUser(username: string, password: string, role: "teacher" | "student", name: string) {
    const created = await admin.auth.admin.createUser({
      email: `${username}@${domain}`,
      password,
      email_confirm: true,
    });
    const id = must({ data: created.data.user?.id ?? null, error: created.error }, "createUser");
    const p = await admin.from("profiles").insert({ id, username, display_name: name, role });
    if (p.error) throw new Error(`e2e setup: profile: ${p.error.message}`);
    return id;
  }
  await makeUser("gv_e2e", "matkhau123", "teacher", "Nguyên");
  const studentId = await makeUser(STUDENT.username, STUDENT.password, "student", "Bé Test");

  const problem = must(
    await admin
      .from("problems")
      .insert({
        title: "Echo",
        statement_md: "In ra đúng số em nhập vào.",
        sample_tests: [{ input: "5", output: "5" }],
        languages: ["cpp", "python"],
      })
      .select("id")
      .single(),
    "problem",
  );
  const tests = await admin.from("test_cases").insert([
    { problem_id: problem.id, ord: 1, input: "5", expected_output: "5", is_sample: true },
    { problem_id: problem.id, ord: 2, input: "7", expected_output: "7", is_sample: false },
  ]);
  if (tests.error) throw new Error(`e2e setup: tests: ${tests.error.message}`);

  // Hạn nằm trong tuần này để "Tuần này đã xong 1/1 bài" tính được.
  const due = weekRange(new Date()).end.toISOString();
  const assignment = must(
    await admin.from("assignments").insert({ title: "E2E", due_at: due }).select("id").single(),
    "assignment",
  );
  for (const [table, row] of [
    ["assignment_problems", { assignment_id: assignment.id, problem_id: problem.id, ord: 1 }],
    ["assignment_students", { assignment_id: assignment.id, student_id: studentId }],
  ] as const) {
    const r = await admin.from(table).insert(row);
    if (r.error) throw new Error(`e2e setup: ${table}: ${r.error.message}`);
  }

  mkdirSync("tests/e2e", { recursive: true });
  writeFileSync(E2E_STATE, JSON.stringify({ assignmentId: assignment.id, problemId: problem.id }));
}
