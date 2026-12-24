# Web chấm bài

Web chấm bài riêng cho học sinh của thầy Nguyên (gia sư Tin/Lý). Học sinh xem BTVN, viết code C++/Python, nộp và xem kết quả từng test cùng lịch sử nộp. Giáo viên tạo bài và test, giao BTVN có hạn nộp, xem bài và code từng em, quản lý tài khoản, xem quota máy chấm và copy một dòng báo phụ huynh. Chi phí gần như bằng 0: Supabase Free, Vercel, Judge0 CE trên RapidAPI (gói Basic, 50 lượt/ngày).

Công nghệ: Next.js 16 (App Router), TypeScript, Tailwind, Supabase (Auth, Postgres, RLS), Judge0 qua adapter `Judge`, Vitest, Playwright.

## Chạy local

```bash
npm install
npx supabase start          # cần Docker
cp .env.example .env.local  # rồi điền giá trị (lấy URL và key từ output của supabase start)
npm run dev
```

Tạo giáo viên local: `npx tsx --env-file=.env.local scripts/create-teacher.ts thay <mật khẩu> "Thầy Nguyên"`.
Muốn không gọi Judge0 thật khi phát triển, đặt `JUDGE_PROVIDER=fake`.

## Biến môi trường

| Biến | Ý nghĩa |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Khóa anon (công khai) |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa service_role, chỉ dùng phía server, không để lộ |
| `JUDGE_PROVIDER` | `judge0` (thật) hoặc `fake` (giả lập, dùng cho dev/e2e) |
| `JUDGE0_BASE_URL` | Mặc định `https://judge0-ce.p.rapidapi.com` |
| `JUDGE0_API_KEY` | Khóa RapidAPI |
| `JUDGE0_API_HOST` | Mặc định `judge0-ce.p.rapidapi.com` |
| `JUDGE0_LANG_CPP` / `JUDGE0_LANG_PYTHON` | ID ngôn ngữ Judge0 (mặc định 54 / 71) |
| `JUDGE_DAILY_LIMIT` | Số lượt chấm tối đa mỗi ngày (mặc định 50) |
| `RUN_RESERVE` | Số lượt giữ lại cho nút chạy thử/kiểm tra của giáo viên (mặc định 10) |
| `CRON_SECRET` | Chuỗi ngẫu nhiên (nên dài 32 ký tự) bảo vệ `/api/judge-queued` |
| `STUDENT_EMAIL_DOMAIN` | Tên miền email giả cho học sinh (mặc định `hocsinh.local`) |

Ngày tính quota theo UTC, reset khoảng 07:00 giờ Việt Nam, cho đến khi spike Judge0 xác nhận cách RapidAPI thực sự reset.

## Triển khai

1. **Supabase.** Tạo project Free, region Singapore. Chạy `npx supabase link --project-ref <ref>` rồi `npx supabase db push` (áp dụng migration 0001 đến 0006). Trên dashboard, mục Auth: TẮT "Allow new users to sign up" và TẮT xác nhận email (tài khoản học sinh dùng email giả nên không có hộp thư để xác nhận; chỉ giáo viên tạo tài khoản). Lưu ý quyền: các hàm quota/chấm được thiết kế chỉ cho `service_role` gọi, dựa vào `revoke` trong migration. Default privileges của Supabase hosted có thể cấp quyền rộng cho `anon`/`authenticated` trên đối tượng mới, nên sau khi push hãy kiểm tra các hàm đó vẫn không gọi được bằng khóa anon.
2. **RapidAPI.** Đăng ký gói Basic (miễn phí) của Judge0 CE và lấy key. Chưa xác nhận được gói có đòi thẻ thanh toán hay tính phí khi vượt giới hạn hay không: phải chạy spike để biết (xem bên dưới) trước khi tin vào "miễn phí".
3. **Vercel.** Import repo GitHub, đặt mọi biến theo `.env.example` với `JUDGE_PROVIDER=judge0` và một `CRON_SECRET` ngẫu nhiên. Cron nằm sẵn trong `vercel.json`: `5 0 * * *` gọi `/api/judge-queued` để chấm các bài đang chờ. Deploy.
4. **Tạo giáo viên production.** Tạo `.env.production.local` (URL, service role key), rồi:
   `npx tsx --env-file=.env.production.local scripts/create-teacher.ts thay <mật khẩu> "Thầy Nguyên"`
5. **Kiểm tra production:**
   - Giáo viên đăng nhập thấy badge "còn 50/50 lượt".
   - Tạo học sinh và bài "Tính tổng hai số" (C++).
   - Kiểm tra bằng lời giải mẫu: hiện "Đúng rồi!" ở mọi test, badge giảm đúng số test.
   - Giao bài. Học sinh đăng nhập trên máy khác, nộp code sai rồi code đúng: lần sai hiện câu `partial` hoặc `none_passed`, lần đúng hiện 3 sao.
   - Bảng theo dõi hiện `3/3`, dòng báo cáo sao chép được.
   - `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/judge-queued` trả JSON có trường `graded`.

### Spike Judge0

```bash
npx tsx --env-file=.env.local scripts/spike-judge0.ts
```

Cần `JUDGE0_API_KEY` trong `.env.local`. Script liệt kê ngôn ngữ, chạy thử và in các header ratelimit để xem giới hạn và cách reset thật của gói. Dùng kết quả này để chốt chuyện thẻ/phí vượt mức và giờ reset quota.

## Chạy test

| Lệnh | Điều kiện |
|---|---|
| `npm run typecheck` | không |
| `npm test` | không (unit, Vitest) |
| `npm run test:sql` | Postgres 16 cục bộ (`scripts/pg-local.sh`, đường dẫn `/usr/lib/postgresql/16/bin`) |
| `npm run test:int` | `npx supabase start` đang chạy, file `.env.test` |
| `npm run test:e2e` | như trên, và `npx playwright install chromium` (e2e chạy với `JUDGE_PROVIDER=fake`) |

## Chưa được chạy khi phát triển

Môi trường phát triển không có Docker và không có khóa RapidAPI, nên các phần sau đã viết nhưng CHƯA từng chạy:

- Test tích hợp TypeScript (`tests/integration/*.int.test.ts`).
- Playwright e2e.
- Spike Judge0 (`scripts/spike-judge0.ts`).
- Triển khai thật (Supabase, Vercel, cron).
- Code Task 8-14 (giao diện và các trang) mới chỉ qua typecheck, chưa được code review.

Đã chạy: SQL qua `test:sql` đến migration 0006, unit test của các task đầu, typecheck.

## Đổi máy chấm

Giao diện `Judge` nằm ở `src/lib/judge/types.ts`; `getJudge()` trong `src/lib/judge/index.ts` chọn adapter theo `JUDGE_PROVIDER`. Để thêm máy chấm khác: viết adapter cài đặt `Judge` (xem `judge0.ts` và `fake.ts`), thêm một nhánh cho tên provider mới trong `getJudge()`, rồi đặt `JUDGE_PROVIDER` tương ứng. Nhớ khớp cấu hình quota (`JUDGE_DAILY_LIMIT`) với giới hạn của nhà cung cấp mới.

## Học Lý: hiện đáp án và cảnh báo

- Giáo viên chọn chế độ hiện đáp án cho từng bài giao; logic duy nhất ở `shouldReveal` (`src/lib/physics/grade.ts`).
- Trình duyệt gửi tín hiệu làm bài (thời gian nhìn câu, rời trang, dán chữ, số lần sửa); server tính mức nghi ngờ bằng `assessSignals` (`src/lib/physics/signals.ts`, ngưỡng ở `SIGNAL_THRESHOLDS`). Chỉ giáo viên thấy, không tự trừ điểm, học sinh không thấy gì.
- Rủi ro: học sinh dùng AI trên thiết bị khác thì chỉ còn tín hiệu thời gian, độ tin thấp.
- Dữ liệu do trình duyệt gửi, có thể bị giả. Server chỉ dùng để gợi ý, không phạt tự động.
- Trên điện thoại, thông báo bật lên có thể làm mất focus ngắn. Đã bỏ qua lần rời dưới 3 giây, và có thể tăng ngưỡng trong `SIGNAL_THRESHOLDS` nếu nhiều cảnh báo nhầm.
- Học sinh không đọc được cột `signals/flags/suspicion` (migration 0010 thu hồi quyền select cả bảng rồi cấp lại theo cột). Cột mới của `physics_submissions` cần được cấp select riêng nếu phía học sinh phải đọc.

## Hạn chế đã biết (để sau)

- Stdin lớn hơn 64KB báo nhầm câu "Code dài quá rồi".
- `/api/run` chưa kiểm tra học sinh có quyền truy cập bài hay không.
- Bài đang chấm bị coi là kẹt sau 120 giây rồi mới được nhận lại.
- Các câu chữ mới do agent tự thêm cần thầy duyệt lại; danh sách ở `.superpowers/sdd/2026-11-30-web-cham-bai/task-8-10-report.md` và `task-11-14-report.md` (thư mục này không nằm trong git).
- Câu báo khi máy chấm lỗi "Máy chấm đang trục trặc. Bài của em sẽ được chấm lại sau nhé." cũng do agent soạn, chưa được thầy xác nhận.

## Nhập bài Tin từ file

Admin → Bài tập Tin → Nhập từ file (`.md`/`.txt`). Mỗi bài là một mục `## Tên bài`:

`````markdown
## Bài 1. Tổng hai số
**Tiêu đề:** Bài 1. Tổng hai số
**Ngôn ngữ:** C++, Python
**Thời gian:** 1000
**Hiện test:** mẫu

**Đề:**
````
Nhập hai số nguyên `a`, `b`. In ra tổng.
````

| # | Input | Output |
|---|---|---|
| ★1 | `3 5` | `8` |
| 2 | `1` ⏎ `2` | `3` |
`````

★ là test mẫu; `⏎` là xuống dòng. `Ngôn ngữ`, `Thời gian`, `Hiện test` (`mẫu` / `tất cả` / `ẩn`) là tùy chọn. Khối lời giải mẫu bị bỏ qua.
