import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const STUDENT = { username: "hs_e2e", password: "matkhau123" };
const state = () =>
  JSON.parse(readFileSync("tests/e2e/.state.json", "utf8")) as { assignmentId: string; problemId: string };

async function login(page: Page, username: string, password: string) {
  await page.goto("/dang-nhap");
  await page.getByLabel("Tên đăng nhập").fill(username);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Vào học" }).click();
  await page.waitForURL("/");
}

async function openProblem(page: Page) {
  const { assignmentId, problemId } = state();
  await page.goto(`/bai/${assignmentId}/${problemId}`);
  await expect(page.getByRole("heading", { name: "Echo" })).toBeVisible();
}

async function typeInEditor(page: Page, text: string) {
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(text);
}

// Các test dùng chung một học sinh và một bài giao; thứ tự quan trọng.
test.describe.configure({ mode: "serial" });

test('student solves homework', async ({ page }) => {
  await login(page, STUDENT.username, STUDENT.password);
  await page.getByRole('link', { name: 'Bắt đầu' }).click();
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText('Đúng rồi!')).toHaveCount(2);
  await page.goto('/');
  await expect(page.getByText('Tuần này đã xong 1/1 bài')).toBeVisible();
});

test('submission history shows the stars and the submitted code', async ({ page }) => {
  await login(page, STUDENT.username, STUDENT.password);
  await page.goto('/lich-su');
  const row = page.getByRole('link', { name: /Echo/ });
  await expect(row).toHaveCount(1);
  await expect(row.locator('[data-filled="2"]')).toBeVisible();
  await row.click();
  await expect(page.getByTestId('code-view')).toBeVisible();
  await expect(page.getByText('Đúng rồi!')).toHaveCount(2);
});

test('compile error shows friendly message', async ({ page }) => {
  await login(page, STUDENT.username, STUDENT.password);
  await openProblem(page);
  await typeInEditor(page, 'COMPILE_ERROR');
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText('Code có lỗi, máy chưa chạy được')).toBeVisible();
});

test('submit button disabled while pending', async ({ page }) => {
  await login(page, STUDENT.username, STUDENT.password);
  await openProblem(page);
  // Giữ phản hồi lại để quan sát trạng thái đang gửi.
  await page.route('**/api/submit', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  const submit = page.getByRole('button', { name: /Nộp bài|Đang chấm/ });
  await submit.click();
  await expect(submit).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Chạy thử' })).toBeDisabled();
  await expect(page.getByText('Đúng rồi!').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nộp bài' })).toBeEnabled();
});

test('run with custom input', async ({ page }) => {
  await login(page, STUDENT.username, STUDENT.password);
  await openProblem(page);
  await page.getByRole('button', { name: 'Chạy thử' }).click();
  await page.getByLabel('Input của em').fill('abc');
  await page.getByRole('button', { name: 'Chạy thử' }).click();
  await expect(page.getByTestId('run-output')).toHaveText('abc');
});
