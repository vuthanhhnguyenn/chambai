# Web chấm bài cho học sinh: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây trang chấm code cho học sinh gia sư. Học sinh làm và nộp bài tập về nhà; giáo viên soạn bài, giao bài và theo dõi. Chạy miễn phí trên Vercel, Supabase và Judge0 (RapidAPI).

**Architecture:** Một dự án Next.js (App Router, TypeScript). Server route gọi Judge0 qua interface `Judge` để sau này đổi máy chấm dễ dàng. Supabase lo Auth (username và email giả), Postgres có RLS, quota đếm bằng hàm SQL nguyên tử. Một Vercel Cron mỗi ngày chấm các bài chờ, đồng thời giữ project Supabase không bị tạm dừng.

**Tech Stack:** Next.js (App Router) + TypeScript, Tailwind + shadcn/ui, `@supabase/ssr` + `@supabase/supabase-js`, Supabase CLI (local dev và migration), `@uiw/react-codemirror` + `@codemirror/lang-cpp` + `@codemirror/lang-python`, `react-markdown` + `remark-gfm`, `zod`, Vitest, Playwright, `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-30-web-cham-bai-design.md`

## Global Constraints

- Mọi chữ hiện cho học sinh bằng tiếng Việt, xưng "em".
- Ngôn ngữ: `'cpp' | 'python'`. ID Judge0 lấy từ env `JUDGE0_LANG_CPP` (mặc định `54`) và `JUDGE0_LANG_PYTHON` (mặc định `71`). Task 1 xác minh lại các giá trị này.
- `JUDGE_DAILY_LIMIT=50`, `RUN_RESERVE=10`. Ngày quota là ngày UTC (reset lúc 07:00 giờ Việt Nam) cho đến khi Task 1 xác minh khác.
- Giới hạn mặc định của bài: `time_limit_ms = 1000`, `memory_limit_kb = 262144`. Code nộp tối đa 64 KB (65536 byte UTF-8).
- `submission_results.actual_output` chỉ lưu với test mẫu, cắt còn 2048 ký tự.
- So khớp output: chuẩn hóa `\r\n` thành `\n`, bỏ khoảng trắng cuối mỗi dòng, bỏ dòng trống ở cuối, sau đó so chính xác.
- Email giả của học sinh: `<username>@hocsinh.local`. Username khớp `^[a-z0-9_]{3,20}$`.
- Trạng thái `submissions.status`: `queued | judging | done | compile_error | system_error | superseded`.
- Không làm: bảng xếp hạng, kỳ thi, tự đăng ký tài khoản, nhận xét trên code, chấm Scratch, checker đặc biệt.
- `SUPABASE_SERVICE_ROLE_KEY` và `JUDGE0_API_KEY` chỉ được import trong file có `import 'server-only'`.
- **Khác với spec (đã ghi lý do):** spec dùng pg_cron cho tác vụ hằng ngày. Plan này dùng **Vercel Cron** gọi `/api/judge-queued` mỗi ngày lúc `5 0 * * *` (UTC). Một cron làm cả hai việc: chấm bài chờ, và truy vấn DB để Supabase Free không tự tạm dừng (rủi ro 3 trong spec). Vercel Hobby cho phép cron chạy 1 lần/ngày.

## Review Focus

1. **Test giáo viên dán từ Windows có `\r\n`**, hoặc học sinh in thừa dấu cách cuối dòng: phải vẫn tính là đúng. Kiểm tra trong Task 4 (`compare.test.ts`).
2. **Bấm Nộp hai lần liên tiếp** (hai request gần như cùng lúc): không được chấm trùng, không đếm quota vượt 50, lần cũ phải thành `superseded` hoặc lần sau không bị chặn sai. Kiểm tra trong Task 6 (`grade.int.test.ts`), và nút Nộp bị khóa khi đang gửi (Task 9).
3. **Bài chưa có test nào được giao cho học sinh:** không được hiện "0/0, đúng hết". Submit phải trả lỗi thân thiện. Kiểm tra trong Task 4 (`outcome`) và Task 6 (route).
4. **Judge0 trả HTTP 429** dù bộ đếm của mình vẫn báo còn lượt (do lệch số đếm): bài nộp giữ `queued`, bộ đếm hôm nay đặt bằng giới hạn, không hiện lỗi hệ thống cho học sinh. Kiểm tra trong Task 5 và Task 6.
5. **Output có tiếng Việt hoặc in quá dài** (vòng lặp in vô hạn): UTF-8 qua base64 phải giải mã đúng; output lưu và hiển thị bị cắt, không làm vỡ trang. Kiểm tra trong Task 5 (base64 UTF-8) và Task 6 (cắt 2048).

---

## Cấu trúc file

```
web-cham-bai/
├─ .env.example                       # mọi biến môi trường (Task 1)
├─ vercel.json                        # cron (Task 7)
├─ middleware.ts                      # làm mới session, chặn route (Task 3)
├─ vitest.config.ts / vitest.int.config.ts / playwright.config.ts
├─ scripts/
│  ├─ spike-judge0.ts                 # xác minh quota, ID ngôn ngữ, thời gian (Task 1)
│  └─ create-teacher.ts               # tạo tài khoản giáo viên (Task 3)
├─ supabase/
│  ├─ migrations/0001_schema.sql      # bảng, index (Task 2)
│  ├─ migrations/0002_functions.sql   # is_teacher, quota RPC (Task 2)
│  ├─ migrations/0003_rls.sql         # policy (Task 2)
│  └─ seed.sql                        # bài mẫu cho dev (Task 2)
├─ src/
│  ├─ lib/supabase/{server,client,admin}.ts   # (Task 3)
│  ├─ lib/auth.ts                             # (Task 3)
│  ├─ lib/judge/{types,judge0,fake,index,quota}.ts   # (Task 5)
│  ├─ lib/grading/{compare,verdict,outcome}.ts       # thuần, không IO (Task 4)
│  ├─ lib/grading/grade-submission.ts                # điều phối chấm (Task 6)
│  ├─ lib/submissions/submit.ts                      # tạo bài nộp + supersede (Task 6)
│  ├─ lib/progress.ts                                # sao, tiến độ tuần (Task 8)
│  ├─ lib/summary.ts                                 # dòng báo cáo phụ huynh (Task 14)
│  ├─ content/encouragements.ts                      # câu khích lệ (Task 4)
│  ├─ content/starter-code.ts                        # code mẫu (Task 9)
│  ├─ components/{Markdown,CodeEditor,ResultPanel,Stars,ProgressBar,ProblemCard,QuotaBadge}.tsx
│  └─ app/
│     ├─ dang-nhap/page.tsx + actions.ts             # (Task 3)
│     ├─ (hoc-sinh)/layout.tsx, page.tsx             # trang chủ (Task 8)
│     ├─ (hoc-sinh)/bai/[assignmentId]/[problemId]/page.tsx   # (Task 9)
│     ├─ (hoc-sinh)/lich-su/page.tsx, [submissionId]/page.tsx # (Task 10)
│     ├─ admin/layout.tsx, page.tsx                  # (Task 11)
│     ├─ admin/hoc-sinh/…                            # (Task 11)
│     ├─ admin/bai-tap/…                             # (Task 12)
│     ├─ admin/giao-bai/…                            # (Task 13)
│     ├─ admin/theo-doi/[assignmentId]/page.tsx, admin/bai-nop/[submissionId]/page.tsx  # (Task 14)
│     └─ api/{submit,run,judge-queued}/route.ts      # (Task 6, 7)
└─ tests/
   ├─ integration/*.int.test.ts       # chạy với Supabase local
   └─ e2e/*.spec.ts                   # Playwright, JUDGE_PROVIDER=fake
```

---

### Task 1: Khởi tạo dự án và làm thử với Judge0

**Files:**
- Create: dự án Next.js `web-cham-bai/`, `.env.example`, `vitest.config.ts`, `vitest.int.config.ts`, `scripts/spike-judge0.ts`, `docs/spike-judge0.md`
- Test: `src/lib/smoke.test.ts` (xóa sau khi chạy)

**Interfaces:**
- Produces: các npm script `dev`, `build`, `test` (unit: `src/**/*.test.ts`), `test:int` (`tests/integration/**/*.int.test.ts`, đọc `.env.test`), `test:e2e`; alias `@/*` trỏ vào `src/*`.

- [ ] **Step 1: Tạo dự án**

```bash
npx create-next-app@latest web-cham-bai --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
cd web-cham-bai
npx shadcn@latest init -d
npx shadcn@latest add button card input label textarea select badge table dialog tabs checkbox sonner
npm i @supabase/supabase-js @supabase/ssr @uiw/react-codemirror @codemirror/lang-cpp @codemirror/lang-python react-markdown remark-gfm zod server-only
npm i -D vitest vite-tsconfig-paths @playwright/test supabase tsx dotenv
npx supabase init
git init && git add -A && git commit -m "chore: scaffold Next.js app"
```

- [ ] **Step 2: Viết `.env.example`** với đúng các khóa sau (giá trị để trống hoặc mặc định):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `JUDGE_PROVIDER=judge0` (`judge0 | fake`), `JUDGE0_BASE_URL=https://judge0-ce.p.rapidapi.com`, `JUDGE0_API_KEY`, `JUDGE0_API_HOST=judge0-ce.p.rapidapi.com`, `JUDGE0_LANG_CPP=54`, `JUDGE0_LANG_PYTHON=71`, `JUDGE_DAILY_LIMIT=50`, `RUN_RESERVE=10`, `CRON_SECRET`, `STUDENT_EMAIL_DOMAIN=hocsinh.local`.

- [ ] **Step 3: Cấu hình Vitest.** `vitest.config.ts` dùng `vite-tsconfig-paths`, include `src/**/*.test.ts`, environment `node`. `vitest.int.config.ts` include `tests/integration/**/*.int.test.ts`, `setupFiles` nạp `.env.test` bằng `dotenv`, `fileParallelism: false`. Thêm script `"test": "vitest run"`, `"test:int": "vitest run -c vitest.int.config.ts"`, `"test:e2e": "playwright test"`.

- [ ] **Step 4: Viết test thử** `src/lib/smoke.test.ts` với `expect(1 + 1).toBe(2)`. Chạy `npm test`, kết quả mong đợi: 1 passed. Xóa file.

- [ ] **Step 5: Viết `scripts/spike-judge0.ts`** (chạy bằng `npx tsx --env-file=.env.local scripts/spike-judge0.ts`). Script cần:
  - Gọi `GET {JUDGE0_BASE_URL}/languages`, in ra id/tên của các dòng chứa "C++" và "Python".
  - Gửi 3 submission C++ (`a+b`) bằng `POST /submissions?base64_encoded=true&wait=true`, đo thời gian từng lần và tổng.
  - Gửi một chương trình Python có lỗi cú pháp, in `status.id` và `stderr` đã giải mã.
  - In các header phản hồi chứa `ratelimit`.

- [ ] **Step 6: Chạy spike, ghi kết quả vào `docs/spike-judge0.md`:** ID ngôn ngữ thật, mỗi lần gọi trừ bao nhiêu (so header ratelimit trước và sau), giờ reset, thời gian 3 lần gọi, lỗi cú pháp Python trả `status.id` nào. Nếu ID khác 54/71 thì sửa mặc định trong `.env.example`. Nếu tổng 3 lần gọi vượt 8 giây thì ghi chú để Task 6 dùng batch và poll.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "chore: env, vitest config, Judge0 spike results"
```

---

### Task 2: Schema, hàm quota và RLS

**Files:**
- Create: `supabase/migrations/0001_schema.sql`, `0002_functions.sql`, `0003_rls.sql`, `supabase/seed.sql`
- Test: `tests/integration/helpers.ts`, `tests/integration/rls.int.test.ts`, `tests/integration/quota.int.test.ts`

**Interfaces:**
- Produces (bảng): đúng như spec mục 6, cộng thêm:
  - `profiles.is_active boolean not null default true`
  - `problems.tests_updated_at timestamptz not null default now()`
  - `problems.updated_at`
  - Không có `submissions.is_late`.
  - `submission_results.test_case_id` FK `on delete set null`.
  - Các FK còn lại `on delete cascade`.
  - Index: `submissions(student_id, assignment_id, problem_id, created_at desc)`, `submissions(status, created_at)`.
- Produces (SQL functions):
  - `public.is_teacher() returns boolean`: `security definer`, `stable`, đọc `profiles.role` của `auth.uid()`.
  - `public.try_reserve_quota(p_n int, p_limit int) returns boolean`: `security definer`. Upsert nguyên tử vào `judge_usage(day = (now() at time zone 'utc')::date)`, chỉ cộng khi `count + p_n <= p_limit`, trả `true` nếu cộng được.
  - `public.refund_quota(p_n int) returns void`: trừ, không xuống dưới 0.
  - `public.set_quota_exhausted(p_limit int) returns void`: đặt `count = p_limit` cho ngày hôm nay.
  - `public.quota_used_today() returns int`.
  - Chỉ role `service_role` có quyền execute bốn hàm quota (`revoke` từ `anon` và `authenticated`).
- Produces (test helper, `tests/integration/helpers.ts`):
  - `adminClient(): SupabaseClient`
  - `createTestUser(role: 'teacher'|'student', username: string): Promise<{id: string; client: SupabaseClient}>`: tạo user bằng admin API, insert profile, đăng nhập bằng anon client.
  - `resetDb(): Promise<void>`: xóa dữ liệu các bảng public và user test.

- [ ] **Step 1: Viết test RLS (đang fail)** `tests/integration/rls.int.test.ts`. Chuẩn bị: một giáo viên, học sinh `hs_a` và `hs_b`; bài `P1` có 1 test mẫu và 1 test ẩn; bài giao `A1` chứa `P1`, chỉ giao cho `hs_a`. Các test:

```ts
it('student cannot read test_cases at all', async () => {
  const { data } = await hsA.client.from('test_cases').select('*');
  expect(data).toEqual([]);
});
it('student sees only problems in their assignments', async () => {
  expect((await hsA.client.from('problems').select('id')).data).toHaveLength(1);
  expect((await hsB.client.from('problems').select('id')).data).toHaveLength(0);
});
it('student cannot insert submissions directly', async () => {
  const { error } = await hsA.client.from('submissions').insert({ /* hợp lệ về cột */ });
  expect(error).not.toBeNull();
});
it('student reads only own submissions', /* hs_b không thấy bài nộp của hs_a do admin tạo */);
it('student cannot change own role', async () => {
  await hsA.client.from('profiles').update({ role: 'teacher' }).eq('id', hsA.id);
  const { data } = await admin.from('profiles').select('role').eq('id', hsA.id).single();
  expect(data!.role).toBe('student');
});
it('teacher reads everything', /* test_cases trả 2 dòng */);
```

- [ ] **Step 2: Viết test quota (đang fail)** `tests/integration/quota.int.test.ts`:

```ts
it('reserves up to the limit and no further', async () => {
  expect(await reserve(3, 5)).toBe(true);
  expect(await reserve(3, 5)).toBe(false);
  expect(await reserve(2, 5)).toBe(true);
  expect(await used()).toBe(5);
});
it('concurrent reservations never exceed limit', async () => {
  const r = await Promise.all(Array.from({ length: 20 }, () => reserve(3, 50)));
  expect(r.filter(Boolean).length).toBe(16);
  expect(await used()).toBe(48);
});
it('refund never goes below zero', /* refund(10) khi used=2 → 0 */);
it('anon/authenticated cannot call try_reserve_quota', /* rpc bằng client học sinh trả error */);
```

- [ ] **Step 3: Chạy test, xác nhận fail**

Chạy `npx supabase start`, rồi ghi URL, anon key và service key từ `npx supabase status` vào `.env.test`. Sau đó chạy `npm run test:int`. Kết quả mong đợi: FAIL (chưa có bảng).

- [ ] **Step 4: Viết ba migration.** Policy trong `0003_rls.sql`:
  - Bật RLS trên mọi bảng.
  - `profiles`: học sinh `select` dòng của mình; giáo viên `all`. Không có policy `update` cho học sinh.
  - `problems`: giáo viên `all`; học sinh `select` khi có dòng `assignment_problems ⋈ assignment_students` nối tới mình.
  - `test_cases`, `judge_usage`: chỉ giáo viên.
  - `assignments`, `assignment_problems`: học sinh `select` khi mình nằm trong `assignment_students`; `assignment_students`: học sinh `select` dòng của mình. Giáo viên `all` trên cả ba.
  - `submissions`: học sinh `select` khi `student_id = auth.uid()`; giáo viên `all`. Không có policy insert hay update cho học sinh.
  - `submission_results`: học sinh `select` khi bài nộp cha là của mình; giáo viên `all`.

  `seed.sql`: hai bài mẫu "Tính tổng hai số" và "Chia lấy dư", mỗi bài 3 test, trong đó 1 test mẫu.

- [ ] **Step 5: Áp migration và chạy test**

Chạy `npx supabase db reset && npm run test:int`. Kết quả mong đợi: mọi test RLS và quota PASS.

- [ ] **Step 6: Commit**

```bash
git add supabase tests/integration && git commit -m "feat(db): schema, quota functions, RLS with tests"
```

---

### Task 3: Supabase client, đăng nhập, middleware, tài khoản giáo viên

**Files:**
- Create: `src/lib/supabase/server.ts`, `client.ts`, `admin.ts`, `src/lib/auth.ts`, `middleware.ts`, `src/app/dang-nhap/page.tsx`, `src/app/dang-nhap/actions.ts`, `scripts/create-teacher.ts`
- Test: `src/lib/auth.test.ts`

**Interfaces:**
- Produces:
  - `createServerSupabase(): Promise<SupabaseClient>` (cookie, theo user)
  - `createBrowserSupabase(): SupabaseClient`
  - `createAdminSupabase(): SupabaseClient` (service role, `server-only`)
  - `usernameToEmail(username: string): string`
  - `isValidUsername(u: string): boolean`
  - `type Profile = { id: string; username: string; display_name: string; role: 'teacher'|'student'; is_active: boolean }`
  - `getCurrentProfile(): Promise<Profile | null>`
  - `requireStudent(): Promise<Profile>` và `requireTeacher(): Promise<Profile>`: cả hai `redirect('/dang-nhap')` khi chưa đăng nhập hoặc tài khoản bị khóa, `redirect('/')` hoặc `redirect('/admin')` khi sai vai trò. Bản dùng cho API route là `requireStudentApi()` / `requireTeacherApi()`, trả `Profile | Response` (401/403 JSON) thay vì redirect.

- [ ] **Step 1: Viết test (đang fail)** `src/lib/auth.test.ts`:

```ts
expect(usernameToEmail('Minh_07')).toBe('minh_07@hocsinh.local');
expect(isValidUsername('minh_07')).toBe(true);
expect(isValidUsername('mi')).toBe(false);
expect(isValidUsername('minh 07')).toBe(false);
expect(isValidUsername('Minh')).toBe(false); // chỉ chữ thường; form tự toLowerCase trước khi kiểm tra
```

- [ ] **Step 2: Chạy** `npm test -- auth`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt** các client theo hướng dẫn chính thức của `@supabase/ssr` cho App Router, và `auth.ts`. Domain email lấy từ `STUDENT_EMAIL_DOMAIN`.
- [ ] **Step 4: Chạy** `npm test -- auth`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Middleware.** Làm mới session cho mọi request trừ `/_next`, file tĩnh và `/api/judge-queued`. Chưa đăng nhập mà vào `/`, `/bai/*`, `/lich-su/*` hoặc `/admin/*` thì chuyển về `/dang-nhap`. Việc kiểm tra vai trò nằm trong layout (`requireStudent` / `requireTeacher`).
- [ ] **Step 6: Trang `/dang-nhap`.** Thẻ ở giữa màn hình có ô "Tên đăng nhập" và "Mật khẩu", nút "Vào học". Server action gọi `signInWithPassword({ email: usernameToEmail(u.toLowerCase()), password })`. Sai thông tin thì hiện "Tên đăng nhập hoặc mật khẩu chưa đúng. Em thử lại nhé." Đúng thì chuyển về `/admin` nếu là giáo viên, `/` nếu là học sinh.
- [ ] **Step 7: `scripts/create-teacher.ts <username> <password> "<Tên hiển thị>"`** dùng admin API: `createUser` (`email_confirm: true`), insert profile `role = 'teacher'`.
- [ ] **Step 8: Kiểm tra tay.** Chạy `npx tsx --env-file=.env.local scripts/create-teacher.ts thay matkhau123 "Thầy Nguyên"`, rồi `npm run dev`, đăng nhập. Kết quả mong đợi: vào `/admin` (lúc này trang trống, chưa sao).
- [ ] **Step 9: Commit:** `git commit -am "feat(auth): username login, supabase clients, middleware"` (nhớ `git add` các file mới).

---

### Task 4: Hàm chấm thuần và câu khích lệ

**Files:**
- Create: `src/lib/grading/compare.ts`, `verdict.ts`, `outcome.ts`, `src/content/encouragements.ts`
- Test: `src/lib/grading/compare.test.ts`, `verdict.test.ts`, `outcome.test.ts`, `src/content/encouragements.test.ts`

**Interfaces:**
- Consumes: `RunResult` từ Task 5. Định nghĩa type ở `src/lib/judge/types.ts` ngay trong task này nếu Task 5 chưa làm; Task 5 giữ nguyên type đó.
- Produces:
  - `normalizeOutput(s: string): string`
  - `outputsMatch(expected: string, actual: string): boolean`
  - `type Verdict = 'AC'|'WA'|'TLE'|'RE'`
  - `isPythonSyntaxError(r: RunResult): boolean`: `status === 'runtime_error'` và `stderr` khớp `/\b(SyntaxError|IndentationError|TabError)\b/`
  - `toVerdict(r: RunResult, expected: string): Verdict | 'CE'`: `compile_error` → `'CE'`; `ok` → AC hoặc WA theo `outputsMatch`; `time_limit` → `'TLE'`; `runtime_error` → `'RE'`. `system_error` thì throw `JudgeSystemError` (export từ `verdict.ts`).
  - `type OutcomeKey = 'all_passed'|'partial'|'none_passed'|'compile_error'|'time_limit'|'many_attempts'`
  - `submissionOutcome(i: { status: 'done'|'compile_error'; verdicts: Verdict[]; attemptNumber: number }): OutcomeKey`
  - `pickEncouragement(key: OutcomeKey, ctx: { passed: number; total: number; attempt: number; late: boolean }, rand?: () => number): string`

- [ ] **Step 1: Viết test (đang fail):**

```ts
// compare.test.ts
expect(outputsMatch('3\n', '3')).toBe(true);
expect(outputsMatch('1 2\r\n3\r\n', '1 2   \n3\n\n\n')).toBe(true);   // Review Focus 1
expect(outputsMatch('1 2', '1  2')).toBe(false);
expect(outputsMatch('Xin chào', 'Xin chào\n')).toBe(true);
expect(outputsMatch('\n1', '1')).toBe(false);                         // dòng trống đầu vẫn tính

// verdict.test.ts
expect(toVerdict({ status: 'ok', stdout: '5\n' }, '5')).toBe('AC');
expect(toVerdict({ status: 'ok', stdout: '6' }, '5')).toBe('WA');
expect(toVerdict({ status: 'compile_error', stdout: '' }, '5')).toBe('CE');
expect(isPythonSyntaxError({ status: 'runtime_error', stdout: '', stderr: '  File "x", line 1\nSyntaxError: invalid syntax' })).toBe(true);
expect(isPythonSyntaxError({ status: 'runtime_error', stdout: '', stderr: 'ZeroDivisionError' })).toBe(false);
expect(() => toVerdict({ status: 'system_error', stdout: '' }, '5')).toThrow(JudgeSystemError);

// outcome.test.ts
expect(submissionOutcome({ status: 'done', verdicts: ['AC','AC'], attemptNumber: 5 })).toBe('all_passed');
expect(submissionOutcome({ status: 'done', verdicts: ['AC','WA'], attemptNumber: 1 })).toBe('partial');
expect(submissionOutcome({ status: 'done', verdicts: ['AC','WA'], attemptNumber: 3 })).toBe('many_attempts');
expect(submissionOutcome({ status: 'done', verdicts: ['AC','TLE'], attemptNumber: 1 })).toBe('time_limit');
expect(submissionOutcome({ status: 'done', verdicts: ['WA','TLE'], attemptNumber: 1 })).toBe('none_passed');
expect(submissionOutcome({ status: 'compile_error', verdicts: [], attemptNumber: 4 })).toBe('compile_error');
expect(() => submissionOutcome({ status: 'done', verdicts: [], attemptNumber: 1 })).toThrow(); // Review Focus 3

// encouragements.test.ts
expect(pickEncouragement('partial', { passed: 2, total: 3, attempt: 1, late: false }, () => 0))
  .toBe('Qua 2/3 test rồi, còn chút xíu nữa thôi.');
expect(pickEncouragement('many_attempts', { passed: 1, total: 3, attempt: 4, late: false }, () => 0))
  .toBe('Lần thứ 4 rồi, kiên trì ghê! Bí quá thì cứ để đấy, buổi sau mình cùng xem.');
expect(pickEncouragement('all_passed', { passed: 3, total: 3, attempt: 1, late: true }, () => 0))
  .toBe('Chuẩn luôn! Qua hết test rồi. Hơi muộn chút, nhưng vẫn làm là tốt rồi!');
```

- [ ] **Step 2: Chạy** `npm test -- grading encouragements`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt.**
  - Quy tắc của `submissionOutcome`, theo thứ tự: compile_error → `compile_error`; tất cả AC → `all_passed`; có TLE và không có WA → `time_limit`; `attemptNumber >= 3` → `many_attempts`; có ít nhất một AC → `partial`; còn lại → `none_passed`.
  - Danh sách câu trong `encouragements.ts` copy nguyên văn từ spec mục 10, theo đúng thứ tự (index 0 là câu đầu). Thay `{passed}`, `{total}`, `{n}`. Nếu `late` thì nối thêm một dấu cách và câu `late`.
- [ ] **Step 4: Chạy** `npm test`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(grading): output compare, verdicts, outcomes, encouragements"`

---

### Task 5: Judge adapter (Judge0, Fake) và quota

**Files:**
- Create: `src/lib/judge/types.ts`, `judge0.ts`, `fake.ts`, `index.ts`, `quota.ts`
- Test: `src/lib/judge/judge0.test.ts`, `src/lib/judge/fake.test.ts`

**Interfaces:**
- Produces (đúng spec mục 5.1):
  - `Language`, `RunRequest`, `RunResult`, `interface Judge { run(req: RunRequest): Promise<RunResult> }`
  - `class QuotaExceededError extends Error`
  - `class Judge0RapidApiJudge implements Judge`, constructor `(cfg: { baseUrl; apiKey; apiHost; langIds: Record<Language, number>; fetchFn?: typeof fetch })`
  - `class FakeJudge implements Judge`: nếu `source` chứa `COMPILE_ERROR` thì trả `compile_error` (`compileOutput: 'fake compile error'`); chứa `TLE` thì `time_limit`; chứa `CRASH` thì `runtime_error`; còn lại `ok` với `stdout = stdin`.
  - `getJudge(): Judge`: chọn theo `JUDGE_PROVIDER`.
  - `quota.ts` (`server-only`, dùng admin client): `reserveQuota(n: number, opts?: { keepReserve?: boolean }): Promise<boolean>` (khi `keepReserve` thì giới hạn là `JUDGE_DAILY_LIMIT - RUN_RESERVE`), `refundQuota(n)`, `markQuotaExhausted()`, `getQuotaStatus(): Promise<{ used: number; limit: number; remaining: number }>`.

- [ ] **Step 1: Viết test (đang fail)** `judge0.test.ts` với `fetchFn` giả:

```ts
it('sends base64 source/stdin with limits and auth headers', async () => {
  // gọi run({language:'cpp', source:'int main(){}', stdin:'1 2', timeLimitMs:1000, memoryLimitKb:262144})
  // URL kết thúc bằng '/submissions?base64_encoded=true&wait=true'
  // headers['X-RapidAPI-Key'] === key, headers['X-RapidAPI-Host'] === host
  // body: language_id 54, cpu_time_limit 1, memory_limit 262144, source_code === btoa-utf8('int main(){}')
});
it.each([
  [3, 'ok'], [4, 'ok'], [5, 'time_limit'], [6, 'compile_error'],
  [7, 'runtime_error'], [11, 'runtime_error'], [12, 'runtime_error'], [13, 'system_error'],
])('maps Judge0 status %i → %s', /* ... */);
it('decodes UTF-8 stdout from base64', /* stdout base64 của 'Xin chào\n' → 'Xin chào\n' */);   // Review Focus 5
it('parses time "0.012" → 12 ms and memory', /* ... */);
it('throws QuotaExceededError on HTTP 429', /* ... */);                                            // Review Focus 4
it('returns system_error on HTTP 5xx or network error', /* ... */);
```

`fake.test.ts`: một test cho mỗi marker, cộng một test echo stdin.

- [ ] **Step 2: Chạy** `npm test -- judge`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt.**
  - Base64 dùng `Buffer.from(s, 'utf8').toString('base64')` và giải mã ngược lại.
  - `cpu_time_limit = timeLimitMs / 1000`, `wall_time_limit = timeLimitMs * 3 / 1000`.
  - `compileOutput` lấy từ `compile_output`.
  - `fetch` có timeout 20 giây (`AbortSignal.timeout(20000)`). Hết thời gian thì trả `system_error`.
  - `quota.ts` gọi các RPC của Task 2.
- [ ] **Step 4: Chạy** `npm test`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(judge): Judge0 RapidAPI adapter, fake judge, quota wrapper"`

---

### Task 6: Nộp bài, chấm bài, chạy thử

**Files:**
- Create: `src/lib/submissions/submit.ts`, `src/lib/grading/grade-submission.ts`, `src/app/api/submit/route.ts`, `src/app/api/run/route.ts`
- Test: `tests/integration/grade.int.test.ts`, `tests/integration/submit-route.int.test.ts`

**Interfaces:**
- Consumes: `Judge`, `reserveQuota`/`refundQuota`/`markQuotaExhausted` (Task 5); `toVerdict`, `isPythonSyntaxError`, `submissionOutcome`, `pickEncouragement` (Task 4); `createAdminSupabase`, `requireStudentApi`, `requireTeacherApi` (Task 3).
- Produces:
  - `createSubmission(i: { studentId: string; problemId: string; assignmentId: string | null; language: Language; source: string }): Promise<{ id: string } | { error: SubmitError }>` với `type SubmitError = 'too_large' | 'empty' | 'language_not_allowed' | 'no_tests' | 'not_assigned'`. Hàm kiểm tra theo thứ tự đó (`not_assigned` bỏ qua khi `assignmentId === null`, trường hợp giáo viên nộp thử). Trong một transaction (RPC hoặc hai câu lệnh nối tiếp bằng admin client), hàm đặt `superseded` cho các bài `queued` cũ cùng (student, assignment, problem), rồi insert bài mới với `status = 'queued'` và `total_count` bằng số test hiện tại.
  - `gradeSubmission(id: string, deps?: { judge?: Judge }): Promise<GradeResult>`:
    - `GradeResult = { status: 'queued'|'done'|'compile_error'|'system_error'|'superseded'; passed: number; total: number; tests: TestView[]; compileOutput?: string; outcome?: OutcomeKey; message?: string }`
    - `TestView = { ord: number; isSample: boolean; verdict: Verdict; timeMs?: number; input?: string; expected?: string; actual?: string }`. Ba trường cuối chỉ có với test mẫu.
  - `POST /api/submit`, body `{ problemId, assignmentId, language, source }`, trả `200 GradeResult` hoặc `400 { error: SubmitError, message: string }`.
  - `POST /api/run`, body `{ problemId, language, source, stdin }`, trả `200 { result: RunResult }` hoặc `429 { error: 'run_quota' , message }`.
  - Câu báo lỗi `SubmitError` (Global copy): `too_large` "Code dài quá rồi (tối đa 64 KB).", `empty` "Em chưa viết code nào.", `language_not_allowed` "Bài này không dùng ngôn ngữ đó.", `no_tests` "Bài này chưa có test, em báo thầy nhé.", `not_assigned` "Bài này chưa được giao cho em."
  - Câu báo khi hết lượt: `message` "Hôm nay máy chấm hết lượt rồi. Bài của em sẽ được chấm vào sáng mai nhé."
  - Câu báo khi hết lượt chạy thử: "Hôm nay hết lượt chạy thử, em vẫn nộp bài được nhé."

- [ ] **Step 1: Viết test (đang fail)** `grade.int.test.ts`, dùng `FakeJudge`, bài có 3 test với output bằng input, `JUDGE_DAILY_LIMIT=50`:

```ts
it('all tests pass → done 3/3, samples expose input/expected/actual, hidden do not', ...);
it('COMPILE_ERROR stops after 1 call, refunds 2', /* status compile_error, quota_used_today() === 1 */);
it('Python syntax error treated as compile error', /* FakeJudge con trả runtime_error kèm stderr SyntaxError */);
it('not enough quota → stays queued, nothing reserved', /* đặt used = 49 trước */);
it('QuotaExceededError mid-run → back to queued, quota marked exhausted, results cleared', ...); // Review Focus 4
it('judge system_error → status system_error, unused quota refunded', ...);
it('attemptNumber counts prior judged submissions for same student/assignment/problem', /* lần nộp thứ 3 → outcome many_attempts */);
it('stores actual_output only for samples, truncated to 2048 chars', /* stdin dài 5000 */);           // Review Focus 5
it('new submit supersedes older queued one', ...);
it('two concurrent submits never exceed quota and leave at most one non-superseded queued', ...);    // Review Focus 2
it('superseded submission is not graded', ...);
```

`submit-route.int.test.ts`, gọi trực tiếp handler `POST` của route bằng một `Request` kèm cookie của học sinh test (hoặc tách `handleSubmit(profile, body)` ra để test):

```ts
it('rejects empty source → 400 empty', ...);
it('rejects 70 KB source → 400 too_large', ...);
it('rejects problem with zero tests → 400 no_tests', ...);                                           // Review Focus 3
it('rejects student not in assignment → 400 not_assigned', ...);
it('teacher may submit with assignmentId null', ...);
it('/api/run returns 429 run_quota when remaining <= RUN_RESERVE', ...);
```

- [ ] **Step 2: Chạy** `npm run test:int`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt `gradeSubmission`.** Thuật toán:

```
load submission; nếu status ∉ {queued, system_error, judging} → trả trạng thái hiện tại
tests = test_cases của problem, sắp theo ord
nếu !reserveQuota(tests.length) → status queued, trả {status:'queued', message}
cập nhật status = judging; xóa submission_results cũ
used = 0
for t in tests:
  used++
  r = judge.run(...)            // QuotaExceededError → refund(tests.length - used + 1), markQuotaExhausted, status queued, return
  nếu t là test đầu và (r.status=compile_error hoặc isPythonSyntaxError(r)) → refund(tests.length - 1), status compile_error, lưu compileOutput (r.compileOutput ?? r.stderr), return
  nếu r.status = system_error → refund(tests.length - used), status system_error, return
  lưu submission_results (verdict = toVerdict(r, t.expected_output))
cập nhật passed_count, status done, judged_at = now()
outcome = submissionOutcome(...); message = pickEncouragement(..., late = created_at > assignment.due_at)
```

`compileOutput` lưu vào cột mới `submissions.compile_output text`, cắt 4000 ký tự. Thêm cột này bằng migration `0004_compile_output.sql`. Hai route gọi `createSubmission` rồi `gradeSubmission`. `export const maxDuration = 60;` trong cả hai file route. Nếu spike ở Task 1 ghi chú cần batch thì đổi vòng lặp sang batch và poll, nhưng giữ nguyên interface.

- [ ] **Step 4: Chạy** `npm run test:int && npm test`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(judge): submission flow with quota, supersede, run endpoint"`

---

### Task 7: Cron hằng ngày (chấm bài chờ và giữ Supabase hoạt động)

**Files:**
- Create: `src/app/api/judge-queued/route.ts`, `vercel.json`
- Test: `tests/integration/judge-queued.int.test.ts`

**Interfaces:**
- Consumes: `gradeSubmission` (Task 6).
- Produces: `GET /api/judge-queued`. Bắt buộc header `Authorization: Bearer ${CRON_SECRET}`, sai thì trả 401. Route chọn các bài có `status in ('queued','system_error')` hoặc (`judging` và `created_at` cũ hơn 10 phút), sắp `created_at` tăng dần, chấm lần lượt đến khi một bài trả `queued` (hết lượt). Trả `{ graded: number, remainingQueued: number }`.

- [ ] **Step 1: Viết test (đang fail):**

```ts
it('401 without correct bearer', ...);
it('grades oldest first and stops when quota runs out', /* 3 bài chờ × 3 test, limit 7 → graded 2, remainingQueued 1 */);
it('retries system_error and stale judging (>10 min)', ...);
it('skips superseded', ...);
```

- [ ] **Step 2: Chạy, xác nhận fail.**
- [ ] **Step 3: Cài đặt route** (`maxDuration = 60`). Sau đó tạo `vercel.json`:

```json
{ "crons": [{ "path": "/api/judge-queued", "schedule": "5 0 * * *" }] }
```

- [ ] **Step 4: Chạy** `npm run test:int`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(cron): daily queued judging + keepalive"`

---

### Task 8: Trang chủ học sinh (hướng B)

**Files:**
- Create: `src/lib/progress.ts`, `src/components/Stars.tsx`, `ProgressBar.tsx`, `ProblemCard.tsx`, `src/app/(hoc-sinh)/layout.tsx`, `src/app/(hoc-sinh)/page.tsx`
- Test: `src/lib/progress.test.ts`

**Interfaces:**
- Produces:
  - `type ProblemProgress = { assignmentId; problemId; title; dueAt: Date; bestPassed: number; total: number; attempted: boolean; done: boolean; overdue: boolean }`
  - `computeProblemProgress(rows: { passed_count: number; status: string; created_at: string }[], total: number, dueAt: Date, now: Date): Pick<ProblemProgress,'bestPassed'|'attempted'|'done'|'overdue'>`. `bestPassed` là giá trị lớn nhất của `passed_count` trong các bài `done`. `done` khi `total > 0 && bestPassed === total`. `overdue` khi `now > dueAt && !done`. `attempted` khi có bài nộp không phải `superseded`.
  - `weekRange(now: Date): { start: Date; end: Date }`: thứ Hai 00:00 đến Chủ nhật 23:59:59.999, múi giờ `Asia/Ho_Chi_Minh`.
  - `weeklyProgress(items: ProblemProgress[], now: Date): { done: number; total: number }`: tính trên các mục có `dueAt` thuộc tuần hiện tại.

- [ ] **Step 1: Viết test (đang fail):**

```ts
expect(computeProblemProgress([{passed_count:2,status:'done',created_at:'…'},{passed_count:3,status:'done',created_at:'…'}], 3, due, now)).toMatchObject({ bestPassed: 3, done: true });
expect(computeProblemProgress([{passed_count:0,status:'compile_error',created_at:'…'}], 3, due, now)).toMatchObject({ bestPassed: 0, attempted: true, done: false });
expect(computeProblemProgress([], 0, due, now).done).toBe(false);
expect(weekRange(new Date('2026-12-06T18:00:00Z')).start.toISOString()).toBe('2026-11-29T17:00:00.000Z'); // CN 6/12 01:00 VN → thứ Hai 30/11 00:00 VN
```

- [ ] **Step 2: Chạy, xác nhận fail.**
- [ ] **Step 3: Cài đặt `progress.ts`.**
- [ ] **Step 4: Chạy** `npm test`. Kết quả mong đợi: PASS.
- [ ] **Step 4b: Nền tảng phong cách** (spec mục 9, "Phong cách giao diện").
  - Chạy `npm i motion`.
  - Nạp font `Be_Vietnam_Pro` (subsets `vietnamese`, `latin`; weights 400/500/700) qua `next/font/google` trong `src/app/layout.tsx`.
  - Định nghĩa trong `globals.css` (biến CSS của shadcn) một màu chính (tím), một màu nhấn (xanh ngọc) và màu sao (vàng hổ phách); `--radius: 1.25rem`.
  - Tạo `src/components/motion/{FadeUpList,CountUpBar,StarBurst}.tsx`. Mọi component kiểm tra `useReducedMotion()` và render tĩnh khi giá trị là `true`.
  - `StarBurst` nhận `count`, `filled`, `celebrate: boolean`; chuỗi hiệu ứng kéo dài tổng cộng ≤ 1,5 s.
- [ ] **Step 5: Layout `(hoc-sinh)`.** Gọi `requireStudent()`. Header gồm tên trang "Lớp code của thầy Nguyên" (đọc `display_name` của giáo viên đầu tiên; nếu không có thì ghi "Lớp code"), link "Bài tập", "Lịch sử", nút "Thoát". Nền sáng, font to (base 16–18px), góc bo `rounded-2xl`.
- [ ] **Step 6: Trang chủ** (server component, dùng client theo user, RLS tự lọc). Bố cục:
  - "Chào {display_name}!", rồi "Tuần này đã xong {done}/{total} bài" kèm `ProgressBar` màu xanh ngọc.
  - Lời chào dùng chữ 32px đậm, thanh tiến độ dùng `CountUpBar`, danh sách bọc trong `FadeUpList`; thẻ nảy nhẹ khi rê chuột (`whileHover={{ y: -4 }}`).
  - Danh sách `ProblemCard`: icon tròn (xong thì tích xanh, làm dở thì ngọn lửa cam, chưa làm thì tên lửa tím; dùng `lucide-react`), tên bài, "Hạn {thứ}, {HH:mm}", `Stars` (số sao bằng `total`, sao vàng bằng `bestPassed`), badge "Quá hạn" màu cam nhạt khi `overdue`, nút "Bắt đầu" hoặc "Làm tiếp" dẫn tới `/bai/{assignmentId}/{problemId}`.
  - Sắp xếp: chưa xong trước (theo hạn tăng dần), đã xong sau.
  - Không có bài: "Chưa có bài tập mới. Em nghỉ ngơi nhé!"
- [ ] **Step 7: Kiểm tra tay** với dữ liệu seed: giáo viên giao 2 bài cho một học sinh test (tạm insert bằng SQL trong Studio), đăng nhập học sinh và thấy 2 thẻ.
- [ ] **Step 8: Commit:** `git commit -m "feat(student): homework home with stars and weekly progress"`

---

### Task 9: Trang làm bài

**Files:**
- Create: `src/content/starter-code.ts`, `src/components/Markdown.tsx`, `CodeEditor.tsx`, `ResultPanel.tsx`, `src/app/(hoc-sinh)/bai/[assignmentId]/[problemId]/page.tsx`, `.../Workspace.tsx` (client component)
- Test: `tests/e2e/student-flow.spec.ts`, `playwright.config.ts`

**Interfaces:**
- Consumes: `POST /api/submit`, `POST /api/run`, `GradeResult` (Task 6).
- Produces:
  - `STARTER_CODE: Record<Language, string>`. Với `cpp`: `#include <iostream>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n`. Với `python`: `# Viết code của em ở đây\n`.
  - `<ResultPanel result={GradeResult} />`. Mỗi test một dòng, nhãn theo verdict: AC "Đúng rồi!", WA "Kết quả chưa khớp", TLE "Chạy quá lâu", RE "Chương trình bị lỗi khi chạy". Test mẫu có thêm ba khối Input / Kết quả đúng / Kết quả của em (font mono, có thanh cuộn, `max-h-40`). Compile error hiện "Code có lỗi, máy chưa chạy được" kèm khối `compileOutput`. Trạng thái queued hiện `message` trong thẻ vàng nhạt. Cuối panel là `message` (câu khích lệ) trong thẻ nổi bật kèm `StarBurst`, với `celebrate` bằng `outcome === 'all_passed'`. Các dòng test hiện lần lượt bằng `FadeUpList`. Vùng đề bài và ô code không có hiệu ứng.

- [ ] **Step 1: Viết e2e (đang fail).** `playwright.config.ts` chạy `npm run dev` với `JUDGE_PROVIDER=fake` trên Supabase local. `globalSetup` tạo giáo viên, học sinh `hs_e2e/matkhau123`, bài "Echo" (2 test, output bằng input, 1 test mẫu) và giao bài.

```ts
test('student solves homework', async ({ page }) => {
  await login(page, 'hs_e2e', 'matkhau123');
  await page.getByRole('link', { name: 'Bắt đầu' }).click();
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText('Đúng rồi!')).toHaveCount(2);
  await page.goto('/');
  await expect(page.getByText('Tuần này đã xong 1/1 bài')).toBeVisible();
});
test('compile error shows friendly message', /* gõ thêm 'COMPILE_ERROR' vào editor → 'Code có lỗi, máy chưa chạy được' */);
test('submit button disabled while pending', /* sau khi click, nút có thuộc tính disabled cho đến khi có kết quả */);   // Review Focus 2
test('run with custom input', /* Chạy thử, nhập 'abc' → output 'abc' */);
```

- [ ] **Step 2: Chạy** `npx playwright install chromium && npm run test:e2e`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt.**
  - Trang server tải bài và bài giao (RLS; `notFound()` nếu không có), truyền `problem` cùng `sample_tests` vào `Workspace`.
  - Bố cục: lưới 2 cột trên `lg`; dưới `lg` xếp chồng (đề ở trên).
  - Cột trái: tiêu đề, `Markdown(statement_md)`, các thẻ "Ví dụ {i}" (Input / Output).
  - Cột phải: `Select` ngôn ngữ (chỉ `problem.languages`), `CodeEditor` (cao 360px, chữ 15px), nút "Chạy thử" (outline) và "Nộp bài" (primary, to), rồi `ResultPanel`.
  - Chạy thử mở `Textarea` "Input của em" và khối "Output".
  - Bản nháp: key localStorage `draft:{problemId}:{language}`, lưu sau 500ms không gõ (debounce), đọc khi tải trang. Không có thì dùng `STARTER_CODE`. Bọc `try/catch` quanh mọi chỗ dùng localStorage.
  - Khi đang gửi: cả hai nút disabled, nút Nộp hiện "Đang chấm…".
  - Lỗi 400 thì hiện `message` bằng toast.
- [ ] **Step 4: Chạy** `npm run test:e2e`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(student): problem workspace with editor, run, submit, results"`

---

### Task 10: Lịch sử nộp bài

**Files:**
- Create: `src/app/(hoc-sinh)/lich-su/page.tsx`, `src/app/(hoc-sinh)/lich-su/[submissionId]/page.tsx`, `src/components/CodeView.tsx`
- Modify: `tests/e2e/student-flow.spec.ts`

**Interfaces:**
- Consumes: `ResultPanel` (Task 9). Thêm hàm `loadGradeResult(submissionId, client): Promise<GradeResult>` vào `grade-submission.ts`. Hàm dựng lại `GradeResult` từ DB và tạo lại `message` bằng `pickEncouragement(..., () => 0)` để câu hiển thị ổn định.
- Produces: `<CodeView code language />`, dùng CodeMirror ở chế độ `readOnly` (dùng lại ở Task 14).

- [ ] **Step 1: Thêm e2e (đang fail):** sau khi nộp bài, vào `/lich-su`, thấy một dòng "Echo" có 2 sao vàng; bấm vào thì thấy code đã nộp và 2 dòng "Đúng rồi!".
- [ ] **Step 2: Chạy, xác nhận fail.**
- [ ] **Step 3: Cài đặt.** Danh sách 50 lần nộp gần nhất (bỏ `superseded`): tên bài, thời gian `dd/MM HH:mm`, sao, nhãn trạng thái ("Đang chờ chấm" / "Lỗi biên dịch" / "Lỗi hệ thống, sẽ chấm lại"). Trang chi tiết: `CodeView` và `ResultPanel`.
- [ ] **Step 4: Chạy** `npm run test:e2e`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(student): submission history"`

---

### Task 11: Khung admin, badge quota, quản lý học sinh

**Files:**
- Create: `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`, `src/components/QuotaBadge.tsx`, `src/app/admin/hoc-sinh/page.tsx`, `src/app/admin/hoc-sinh/actions.ts`
- Test: `tests/integration/students-admin.int.test.ts`

**Interfaces:**
- Consumes: `requireTeacher`, `createAdminSupabase`, `getQuotaStatus`, `isValidUsername`, `usernameToEmail`.
- Produces (server actions trong `hoc-sinh/actions.ts`; logic tách ra `src/lib/admin/students.ts` để test):
  - `createStudent(i: { username; displayName; password }): Promise<{ ok: true } | { ok: false; error: 'invalid_username'|'username_taken'|'weak_password' }>`. Mật khẩu tối thiểu 6 ký tự.
  - `resetStudentPassword(id: string, password: string)`
  - `setStudentActive(id: string, active: boolean)`. Khi khóa: `auth.admin.updateUserById(id, { ban_duration: '876000h' })` và `is_active = false`. Khi mở: `ban_duration: 'none'`.

- [ ] **Step 1: Viết test (đang fail):** tạo học sinh xong thì đăng nhập được bằng anon client; trùng username trả `username_taken`; `'Ab'` trả `invalid_username`; khóa xong thì đăng nhập bị lỗi; mở lại thì đăng nhập được.
- [ ] **Step 2: Chạy, xác nhận fail.**
- [ ] **Step 3: Cài đặt `students.ts`** và trang. Bảng có các cột tên đăng nhập, tên hiển thị, trạng thái, các nút "Đặt lại mật khẩu" (dialog) và "Khóa" / "Mở khóa"; form "Thêm học sinh".
- [ ] **Step 4: Layout admin** (gọi `requireTeacher()`): thanh bên với các mục "Bài tập", "Giao bài", "Học sinh"; header có `QuotaBadge` "Máy chấm hôm nay: còn {remaining}/{limit} lượt" (đỏ khi `remaining < 10`). `/admin` chuyển hướng sang `/admin/giao-bai`.
- [ ] **Step 5: Chạy** `npm run test:int`. Kết quả mong đợi: PASS.
- [ ] **Step 6: Commit:** `git commit -m "feat(admin): layout, quota badge, student accounts"`

---

### Task 12: Admin, soạn bài và test

**Files:**
- Create: `src/lib/admin/problems.ts`, `src/app/admin/bai-tap/page.tsx`, `moi/page.tsx`, `[id]/page.tsx`, `ProblemForm.tsx`, `actions.ts`
- Test: `tests/integration/problems-admin.int.test.ts`

**Interfaces:**
- Produces:
  - `type ProblemInput = { title: string; statementMd: string; languages: Language[]; timeLimitMs: number; memoryLimitKb: number; tests: { input: string; expectedOutput: string; isSample: boolean }[] }`, validate bằng zod: title 1–200 ký tự, `languages` ít nhất 1, `timeLimitMs` từ 100 đến 5000, tối đa 20 test.
  - `saveProblem(id: string | null, input: ProblemInput): Promise<{ id: string }>`: ghi `problems`, thay toàn bộ `test_cases` (giữ `ord` theo thứ tự trong form), cập nhật `sample_tests` từ các test có `isSample`. Chỉ đặt `tests_updated_at = now()` khi input hoặc output của test thay đổi so với bản đang có.
  - `deleteProblem(id)`.

- [ ] **Step 1: Viết test (đang fail):** lưu bài mới với 3 test (1 mẫu) thì `sample_tests` có đúng 1 phần tử; lưu lại mà chỉ đổi tiêu đề thì `tests_updated_at` không đổi; đổi một output thì `tests_updated_at` tăng; zod từ chối khi `languages: []`.
- [ ] **Step 2: Chạy, xác nhận fail.**
- [ ] **Step 3: Cài đặt `problems.ts`** và UI:
  - Danh sách bài (tiêu đề, số test, ngôn ngữ, ngày sửa).
  - Form gồm tiêu đề; đề markdown với tab "Viết" / "Xem trước" (dùng `Markdown`); checkbox C++ và Python (mặc định chọn cả hai); giới hạn thời gian.
  - Danh sách test: mỗi test có hai textarea mono Input / Output, checkbox "Test mẫu", nút xóa; nút "+ Thêm test".
- [ ] **Step 4: Nút "Kiểm tra bằng lời giải mẫu"** ở trang sửa bài: dialog có chọn ngôn ngữ và `CodeEditor`, gửi `POST /api/submit` với `assignmentId: null`, hiện `ResultPanel`. Ghi chú nhỏ: "Mỗi lần kiểm tra tốn {số test} lượt máy chấm."
- [ ] **Step 5: Chạy** `npm run test:int`. Kết quả mong đợi: PASS. Kiểm tra tay: tạo bài, kiểm tra bằng lời giải đúng thì ra "Đúng rồi!" ở tất cả test.
- [ ] **Step 6: Commit:** `git commit -m "feat(admin): problem editor with tests and reference check"`

---

### Task 13: Admin, giao bài

**Files:**
- Create: `src/lib/admin/assignments.ts`, `src/app/admin/giao-bai/page.tsx`, `moi/page.tsx`, `[id]/page.tsx`, `AssignmentForm.tsx`, `actions.ts`
- Test: `tests/integration/assignments-admin.int.test.ts`

**Interfaces:**
- Produces:
  - `type AssignmentInput = { title: string; dueAt: string /* ISO */; problemIds: string[] /* có thứ tự */; studentIds: string[] }`, mỗi danh sách ít nhất 1 phần tử.
  - `saveAssignment(id: string | null, input): Promise<{ id: string }>`: thay toàn bộ `assignment_problems` (`ord` theo mảng) và `assignment_students`.

- [ ] **Step 1: Viết test (đang fail):** sau khi lưu, học sinh được giao thấy các bài qua client của mình còn học sinh khác thì không; sửa bỏ một học sinh thì học sinh đó không còn thấy bài; thứ tự `ord` đúng theo mảng.
- [ ] **Step 2: Chạy, xác nhận fail.**
- [ ] **Step 3: Cài đặt.**
  - Danh sách bài giao (tiêu đề, hạn, số bài, số học sinh), mỗi dòng có link "Theo dõi" (`/admin/theo-doi/{id}`) và "Sửa".
  - Form gồm tiêu đề (mặc định "BTVN buổi …"); hạn nộp (`datetime-local`, hiểu là giờ Việt Nam, đổi sang ISO); chọn bài bằng checkbox kèm nút lên/xuống để sắp thứ tự; chọn học sinh bằng checkbox (chỉ học sinh đang hoạt động).
- [ ] **Step 4: Chạy** `npm run test:int`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(admin): assignments"`

---

### Task 14: Admin, theo dõi, xem bài nộp, chấm lại, dòng báo cáo phụ huynh

**Files:**
- Create: `src/lib/summary.ts`, `src/app/admin/theo-doi/[assignmentId]/page.tsx`, `src/app/admin/bai-nop/[submissionId]/page.tsx`, `src/app/admin/bai-nop/actions.ts`
- Test: `src/lib/summary.test.ts`, `tests/e2e/teacher-flow.spec.ts`

**Interfaces:**
- Consumes: `computeProblemProgress` (Task 8), `CodeView` (Task 10), `ResultPanel` và `loadGradeResult` (Task 9–10), `gradeSubmission` (Task 6).
- Produces:
  - `buildParentSummary(i: { assignmentTitle: string; problems: { title: string; bestPassed: number; total: number; attempted: boolean; bestWasLate: boolean }[] }): string`
  - Server action `rejudgeSubmission(id: string): Promise<GradeResult>`: đặt `status = 'queued'` rồi gọi `gradeSubmission`.

- [ ] **Step 1: Viết test (đang fail)** `summary.test.ts` với đúng các chuỗi này:

```ts
expect(buildParentSummary({ assignmentTitle: 'BTVN buổi 3', problems: [
  { title: 'A', bestPassed: 3, total: 3, attempted: true, bestWasLate: false },
  { title: 'B', bestPassed: 3, total: 3, attempted: true, bestWasLate: false },
  { title: 'C', bestPassed: 3, total: 3, attempted: true, bestWasLate: false },
  { title: 'Chia lấy dư', bestPassed: 2, total: 3, attempted: true, bestWasLate: false },
]})).toBe('BTVN buổi 3: 3/4 bài đúng hết, 1 bài đúng 2/3 test. Nộp đúng hạn.');

expect(buildParentSummary({ assignmentTitle: 'BTVN buổi 4', problems: [
  { title: 'Chia lấy dư', bestPassed: 3, total: 3, attempted: true, bestWasLate: true },
  { title: 'Số chẵn lẻ', bestPassed: 0, total: 2, attempted: false, bestWasLate: false },
]})).toBe('BTVN buổi 4: 1/2 bài đúng hết, 1 bài chưa làm. Bài "Chia lấy dư" làm xong sau hạn.');
```

  Quy tắc ghép câu: `"{title}: {x}/{n} bài đúng hết"`; với mỗi bài làm dở thì thêm `", 1 bài đúng {p}/{t} test"` (mỗi bài một cụm, theo thứ tự); nếu có bài chưa làm thì thêm `", {k} bài chưa làm"`; rồi `"."`. Sau đó, nếu không có bài nào `bestWasLate` thì thêm `" Nộp đúng hạn."`; nếu có thì thêm `' Bài "{t1}", "{t2}" làm xong sau hạn.'`. Nếu chưa làm bài nào (mọi bài `attempted = false`) thì không thêm câu nào về hạn nộp.

- [ ] **Step 2: Chạy, xác nhận fail.**
- [ ] **Step 3: Cài đặt `summary.ts`.** `bestWasLate` nghĩa là lần nộp có `passed_count` lớn nhất (nếu bằng nhau thì lấy lần sớm nhất) có `created_at > due_at`.
- [ ] **Step 4: Trang theo dõi.** Bảng gồm hàng là học sinh và cột là bài.
  - Ô hiện `{bestPassed}/{total}`, nền xanh khi xong, vàng khi làm dở, xám khi chưa làm. Có chấm cam nếu lần tốt nhất là nộp muộn, nhãn nhỏ "test đã sửa" nếu `judged_at < problems.tests_updated_at`.
  - Bấm vào ô mở danh sách các lần nộp (thời gian, kết quả, link `/admin/bai-nop/{id}`).
  - Cột cuối là "Báo cáo": dòng `buildParentSummary` kèm nút "Sao chép" (`navigator.clipboard.writeText`, toast "Đã sao chép").
- [ ] **Step 5: Trang `/admin/bai-nop/[id]`.** Thông tin học sinh, bài và thời gian (đánh dấu "Nộp muộn" nếu có), `CodeView`, `ResultPanel`. Với giáo viên, hiện input/output của mọi test, kể cả test ẩn (đọc qua admin client). Nút "Chấm lại" kèm ghi chú "Tốn {total} lượt".
- [ ] **Step 6: Viết e2e `teacher-flow.spec.ts`.** Giáo viên đăng nhập, tạo học sinh, tạo bài "Echo" 2 test, giao bài; học sinh đăng nhập và nộp; giáo viên mở theo dõi và thấy ô `2/2`, dòng báo cáo chứa "1/1 bài đúng hết". Chạy `npm run test:e2e`. Kết quả mong đợi: PASS.
- [ ] **Step 7: Chạy toàn bộ** `npm test && npm run test:int && npm run test:e2e && npm run build`. Kết quả mong đợi: tất cả PASS, build không lỗi.
- [ ] **Step 8: Commit:** `git commit -m "feat(admin): tracking grid, submission viewer, rejudge, parent summary"`

---

### Task 15: Deploy lên Supabase Cloud và Vercel

**Files:**
- Create: `README.md` (hướng dẫn chạy local, deploy, tạo giáo viên, đổi máy chấm)

- [ ] **Step 1: Supabase.**
  - Tạo project Free (region Singapore).
  - Chạy `npx supabase link --project-ref <ref>`, rồi `npx supabase db push`.
  - Trong Auth settings: tắt "Allow new users to sign up" và tắt xác nhận email.
- [ ] **Step 2: RapidAPI.** Đăng ký gói Basic (miễn phí) của Judge0 CE, lấy key. Nếu gói yêu cầu thẻ thanh toán hoặc có tính phí khi vượt giới hạn (kết quả spike ở Task 1), ghi rõ trong README.
- [ ] **Step 3: Vercel.**
  - Import repo GitHub. Đặt mọi env theo `.env.example` với `JUDGE_PROVIDER=judge0`, cùng một `CRON_SECRET` ngẫu nhiên dài 32 ký tự.
  - Deploy.
- [ ] **Step 4: Tạo giáo viên trên production:** `npx tsx --env-file=.env.production.local scripts/create-teacher.ts thay <mật khẩu> "Thầy Nguyên"`.
- [ ] **Step 5: Kiểm tra trên production.** Kết quả mong đợi ở mỗi bước:
  - Giáo viên đăng nhập thấy badge "còn 50/50 lượt".
  - Tạo học sinh và bài "Tính tổng hai số" (C++).
  - Kiểm tra bằng lời giải mẫu thì hiện "Đúng rồi!" ở mọi test, badge giảm đúng số test.
  - Giao bài cho học sinh. Học sinh đăng nhập trên máy khác, nộp code sai rồi code đúng: lần sai hiện câu `partial` hoặc `none_passed`, lần đúng hiện 3 sao.
  - Bảng theo dõi hiện `3/3`, dòng báo cáo sao chép được.
  - Gọi `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/judge-queued`, kết quả JSON có trường `graded`.
- [ ] **Step 6: Commit** README: `git commit -m "docs: README with deploy and operations guide"`. Push lên GitHub để Vercel tự deploy.
