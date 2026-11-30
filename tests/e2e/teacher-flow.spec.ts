import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

const TEACHER = { username: "gv_e2e", password: "matkhau123" };
const STUDENT = { username: "hs_tf", password: "matkhau123" };
const PROBLEM = "Echo GV";
const ASSIGNMENT = "BTVN e2e giáo viên";

async function login(page: Page, username: string, password: string, url: string | RegExp) {
  await page.goto("/dang-nhap");
  await page.getByLabel("Tên đăng nhập").fill(username);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Vào học" }).click();
  await page.waitForURL(url);
}

async function cleanup() {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: p } = await admin.from("profiles").select("id").eq("username", STUDENT.username).maybeSingle();
  if (p) await admin.auth.admin.deleteUser(p.id);
  await admin.from("assignments").delete().eq("title", ASSIGNMENT);
  await admin.from("problems").delete().eq("title", PROBLEM);
}

test.beforeAll(cleanup);
test.afterAll(cleanup);

test("teacher creates a student, problem and assignment, then tracks the student's submission", async ({
  page,
  browser,
  baseURL,
}) => {
  await login(page, TEACHER.username, TEACHER.password, /\/admin/);

  // Học sinh
  await page.goto("/admin/hoc-sinh");
  await page.getByLabel("Tên đăng nhập").fill(STUDENT.username);
  await page.getByLabel("Tên hiển thị").fill("Bé Giáo Viên Test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill(STUDENT.password);
  await page.getByRole("button", { name: "Thêm học sinh" }).click();
  await expect(page.getByText("Đã thêm học sinh")).toBeVisible();

  // Bài "Echo" với 2 test
  await page.goto("/admin/bai-tap/moi");
  await page.getByLabel("Tiêu đề").fill(PROBLEM);
  await page.getByRole("button", { name: "+ Thêm test" }).click();
  await page.locator("#in-0").fill("5");
  await page.locator("#out-0").fill("5");
  await page.getByRole("button", { name: "+ Thêm test" }).click();
  await page.locator("#in-1").fill("7");
  await page.locator("#out-1").fill("7");
  await page.getByRole("button", { name: "Lưu bài" }).click();
  await page.waitForURL(/\/admin\/bai-tap\/[0-9a-f-]{36}$/);

  // Giao bài
  await page.goto("/admin/giao-bai/moi");
  await page.getByLabel("Tiêu đề").fill(ASSIGNMENT);
  await page.getByLabel("Hạn nộp (giờ Việt Nam)").fill("2099-12-31T12:00");
  await page.getByRole("checkbox", { name: PROBLEM }).click();
  await page.getByRole("checkbox", { name: new RegExp(STUDENT.username) }).click();
  await page.getByRole("button", { name: "Lưu bài giao" }).click();
  await page.waitForURL(/\/admin\/giao-bai$/);

  // Học sinh nộp bài
  const ctx = await browser.newContext({ baseURL });
  const sp = await ctx.newPage();
  await login(sp, STUDENT.username, STUDENT.password, "/");
  await sp.getByRole("link", { name: "Bắt đầu" }).click();
  await sp.getByRole("button", { name: "Nộp bài" }).click();
  await expect(sp.getByText("Đúng rồi!")).toHaveCount(2);
  await ctx.close();

  // Theo dõi
  await page.goto("/admin/giao-bai");
  await page.getByRole("row", { name: new RegExp(ASSIGNMENT) }).getByRole("link", { name: "Theo dõi" }).click();
  await expect(page.getByRole("button", { name: "2/2" })).toBeVisible();
  await expect(page.getByText(/1\/1 bài đúng hết/)).toBeVisible();
});
