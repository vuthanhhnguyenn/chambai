# Thiết kế: Web chấm bài cho học sinh

Ngày: 2026-11-30 · Người làm: Vũ Thành Nguyên (giáo viên và cũng là dev)

## 1. Mục đích

Đây là trang chấm code nhỏ, chỉ dành cho học sinh gia sư của chính giáo viên: học sinh từ tiểu học đến THPT, học C++ và Python. Học sinh đầu tiên là một em lớp 7 đang học C++ cơ bản (cin/cout, phép toán, `/`, `%`, sắp học if/else).

Lý do không dùng các trang có sẵn (LQDOJ, beecrowd, VNOJ):
- Bài trên đó quá khó so với trình độ học sinh.
- Giáo viên không tự giao bài tập về nhà rồi kiểm tra được.

Vì vậy trang này làm tốt hai việc chính:
1. **Kho bài riêng:** giáo viên tự soạn đề dễ, bám theo bài giảng, có test chấm tự động.
2. **Giao bài và kiểm tra:** giáo viên giao bài có hạn nộp, rồi xem ai đã làm, đúng bao nhiêu test và code ra sao.

Sau mỗi buổi học, giáo viên phải gửi phụ huynh một báo cáo có mục "hoàn thành BTVN". Trang cung cấp sẵn một dòng tóm tắt để chép thẳng vào báo cáo.

## 2. Mục tiêu, không làm, coi là thất bại nếu

**Mục tiêu**
- Học sinh xem bài được giao, viết code, chạy thử, nộp bài và thấy kết quả từng test kèm lời giải thích dễ hiểu và một câu khích lệ.
- Học sinh xem lại lịch sử các lần nộp.
- Giáo viên soạn bài, giao bài, theo dõi tiến độ, đọc code học sinh nộp và tạo tài khoản học sinh.
- Chi phí 0 đồng ở quy mô hiện tại.
- Code ít và đơn giản. Chừa sẵn đường để thay máy chấm sau này.

**Không làm (ít nhất ở bản đầu)**
- Bảng xếp hạng, kỳ thi, kho bài công khai, tự đăng ký tài khoản.
- Nhận xét trên code (giáo viên chữa trực tiếp trong buổi học).
- Chấm Scratch, checker đặc biệt, bài tương tác. Chỉ so khớp output.
- Tài khoản phụ huynh, phát hiện đạo code.
- Trang quản lý danh sách câu khích lệ (sửa trực tiếp trong file code).

**Coi là thất bại nếu**
- Học sinh nhỏ bị kẹt vì thông báo khó hiểu và không biết làm gì tiếp.
- Test ẩn hoặc API key bị lộ ra trình duyệt.
- Giáo viên mất nhiều công quản trị hơn cách làm hiện tại.
- Phát sinh chi phí.

## 3. Ràng buộc

- **Máy chấm:** Judge0 CE qua RapidAPI, gói miễn phí giới hạn 50 lượt/ngày. Giáo viên đã chọn dùng gói này trước, khi nào đông học sinh hơn sẽ đổi máy chấm.
- **Quy mô:** vài học sinh, mỗi bài 2–3 test. Mỗi test tính một lượt, nên mỗi ngày nộp được khoảng 16–25 lần.
- **Hạ tầng miễn phí:** Vercel Hobby để host Next.js, Supabase Free cho Auth, Postgres và cron.
- **Giáo viên quen** Next.js/TypeScript, có nền Java/Spring Boot.
- **Ngôn ngữ chấm:** C++ và Python 3.

## 4. Các cách đã cân nhắc

| Cách | Mô tả | Được | Mất |
|---|---|---|---|
| **A. Next.js trên Vercel và Supabase** (đã chọn) | Một dự án Next.js. API route hoặc server action gọi Judge0. Supabase lo Auth, DB, RLS và cron | Đúng bộ công cụ giáo viên dùng hằng ngày, một codebase TS, deploy miễn phí | Phụ thuộc Vercel (nhưng chuyển sang VM vẫn dễ) |
| B. SPA (Vite) và Supabase Edge Functions | Frontend tĩnh, chấm bài trong Edge Function (Deno) | Không cần Vercel | Phải làm việc với hai môi trường, debug khó hơn, mất các tiện ích của Next.js |
| C. Tự cài OJ mã nguồn mở (Hydro/DMOJ) trên VM | Dùng hệ thống có sẵn | Nhiều tính năng sẵn, chấm không giới hạn | Phải tự quản lý máy chủ, không dùng Supabase, khó làm giao diện cho trẻ nhỏ |

Giáo viên chọn **A**.

## 5. Kiến trúc

```
Trình duyệt (Next.js UI)
   │  session Supabase
   ▼
Next.js server (API route / server action trên Vercel)
   ├─ Supabase (service role): đọc test ẩn, ghi bài nộp và kết quả
   └─ Judge adapter ──► Judge0 trên RapidAPI (key chỉ có phía server)
Supabase pg_cron (mỗi ngày) ──► gọi route chấm các bài "chờ chấm"
```

### 5.1 Judge adapter (đường để đổi máy chấm)

Toàn bộ code còn lại chỉ biết đến interface này. Muốn đổi máy chấm thì chỉ viết lại phần cài đặt bên trong. Nếu sau này tự dựng Judge0 trên VM thì gần như chỉ cần đổi base URL và key.

```ts
type Language = 'cpp' | 'python';

interface RunRequest {
  language: Language;
  source: string;
  stdin: string;
  timeLimitMs: number;
  memoryLimitKb: number;
}

interface RunResult {
  status: 'ok' | 'compile_error' | 'runtime_error' | 'time_limit' | 'system_error';
  stdout: string;
  stderr?: string;
  compileOutput?: string;
  timeMs?: number;
  memoryKb?: number;
}

interface Judge {
  run(req: RunRequest): Promise<RunResult>; // 1 lần gọi = 1 lượt quota
}
```

- Cài đặt hiện tại: `Judge0RapidApiJudge`. Biến môi trường: `JUDGE0_BASE_URL`, `JUDGE0_API_KEY`, `JUDGE0_API_HOST`.
- Việc **so khớp output và tính verdict nằm ngoài adapter**, ở tầng ứng dụng.
- **So khớp:** bỏ khoảng trắng cuối mỗi dòng và các dòng trống ở cuối, rồi so chính xác.

### 5.2 Đếm quota

- Bảng `judge_usage(day date primary key, count int)`. Mỗi lần gọi `Judge.run` thì cộng 1 (tăng nguyên tử, ví dụ qua RPC).
- "Ngày" tính theo chu kỳ reset của RapidAPI. **Cần kiểm tra** giờ reset; nếu không rõ thì giả định 00:00 UTC, tức 07:00 giờ Việt Nam.
- Giới hạn đặt trong biến môi trường `JUDGE_DAILY_LIMIT=50`.
- **Dự trữ cho nộp bài thật:** khi còn ít hơn `RUN_RESERVE` lượt (mặc định 10), nút **Chạy thử** tạm khóa và báo "Hôm nay hết lượt chạy thử, em vẫn nộp bài được nhé". Ngưỡng này do mình tự đặt.

## 6. Dữ liệu (Supabase Postgres)

| Bảng | Cột chính |
|---|---|
| `profiles` | `id` (= `auth.users.id`), `username` unique, `display_name`, `role` ('teacher' \| 'student'), `created_at` |
| `problems` | `id`, `title`, `statement_md`, `sample_tests` jsonb `[{input, output}]` (để hiển thị), `languages` text[] (`cpp`, `python`), `time_limit_ms` (mặc định 1000), `memory_limit_kb` (mặc định 262144), `created_at` |
| `test_cases` | `id`, `problem_id`, `ord`, `input`, `expected_output`, `is_sample` bool. **Chỉ giáo viên và service role đọc được** |
| `assignments` | `id`, `title` (ví dụ "BTVN buổi 3"), `due_at`, `created_at` |
| `assignment_problems` | `assignment_id`, `problem_id`, `ord` |
| `assignment_students` | `assignment_id`, `student_id` |
| `submissions` | `id`, `student_id`, `problem_id`, `assignment_id` (nullable), `language`, `source_code`, `status` ('queued' \| 'judging' \| 'done' \| 'compile_error' \| 'system_error' \| 'superseded'), `passed_count`, `total_count`, `created_at`, `judged_at` (trạng thái muộn tính khi hiển thị) |
| `submission_results` | `id`, `submission_id`, `test_case_id`, `verdict` ('AC' \| 'WA' \| 'TLE' \| 'RE'), `time_ms`, `memory_kb`, `actual_output` (chỉ lưu với test mẫu, cắt bớt 2 KB) |
| `judge_usage` | `day`, `count` |

`sample_tests` trong `problems` là bản sao của các test có `is_sample = true`, cập nhật mỗi khi giáo viên lưu bài. Nhờ vậy học sinh xem được test mẫu mà không bao giờ chạm vào bảng `test_cases`.

**Phân quyền (RLS)**
- Học sinh đọc được: profile của mình; các `problems` thuộc bài giao cho mình; `assignments` mình được giao; `submissions` và `submission_results` của mình.
- Học sinh **không** ghi trực tiếp `submissions`. Mọi lần nộp đi qua server route, route kiểm tra session rồi ghi bằng service role. Cách này đảm bảo chỉ server mới chấm và ghi kết quả.
- Giáo viên đọc và ghi được tất cả.
- Không có route nào trả `test_cases` ẩn về cho tài khoản học sinh.

**Bài không nằm trong bài giao nào:** học sinh không thấy. Bản đầu không có kho bài tự luyện.

**Các quyết định về dữ liệu (đề xuất của Claude, giáo viên có thể sửa)**
- **Bài nộp luôn gắn với một bài giao:** học sinh nộp bài từ học sinh luôn có `assignment_id`; giá trị null chỉ dành cho lần nộp thử của giáo viên. Sao, điểm tốt nhất, trạng thái muộn và dòng tóm tắt chỉ tính các lần nộp thuộc bài giao đó. Một bài nằm trong hai bài giao thì được tính riêng cho từng bài giao.
- **`is_late` không lưu cố định:** giá trị được tính khi hiển thị bằng cách so `created_at` với `due_at` hiện tại, nên giáo viên dời hạn thì trạng thái muộn tự cập nhật. Cột `is_late` trong bảng `submissions` bỏ đi, thay bằng view hoặc phép tính.
- **Sửa test sau khi đã có bài nộp:** kết quả cũ giữ nguyên, không tự chấm lại để khỏi tốn quota. `submission_results.test_case_id` đặt `on delete set null`. Nếu bài đã sửa test sau khi một lần nộp được chấm, bảng theo dõi hiện nhãn nhỏ "test đã sửa". Giáo viên có nút **Chấm lại** cho từng lần nộp nếu cần.
- **Giáo viên nộp thử:** ở trang sửa bài có nút **Kiểm tra bằng lời giải mẫu**. Nút này dùng chung route chấm, có tốn quota, lưu với `student_id` là giáo viên và `assignment_id = null`, không hiện trong bảng theo dõi. Dùng để kiểm tra output mong muốn có đúng không trước khi giao bài.

## 7. Luồng chấm bài

**Nộp bài**: `POST /api/submit {problemId, assignmentId?, language, source}`
1. Kiểm tra session, vai trò học sinh và quyền làm bài. Ngôn ngữ phải nằm trong `problems.languages`. Code tối đa 64 KB.
2. Tạo `submissions` với `status = queued`, `total_count` bằng số test hiện tại.
3. Nếu số lượt còn lại ≥ số test: chuyển sang `judging` rồi chạy từng test qua `Judge.run`. Lỗi biên dịch ở test đầu thì dừng luôn và đặt `status = compile_error` (chỉ tốn 1 lượt). Xong thì ghi `submission_results`, `passed_count`, `status = done`.
4. Nếu không đủ lượt: giữ `queued` và báo học sinh "Bài của em sẽ được chấm vào sáng mai".
5. Lỗi mạng hoặc lỗi Judge0: `status = system_error`, cron sẽ chấm lại.
5b. **Lỗi cú pháp Python:** Judge0 báo lỗi cú pháp Python là lỗi khi chạy. Vì vậy nếu test đầu tiên trả về `runtime_error` và `stderr` có `SyntaxError` hoặc `IndentationError` thì coi như `compile_error`: dừng ngay, chỉ tốn 1 lượt, dùng câu khích lệ dành cho lỗi biên dịch.
5c. **Giới hạn hàng đợi:** mỗi học sinh, với mỗi bài trong một bài giao, chỉ giữ **lần nộp `queued` mới nhất**. Khi nộp lần mới mà lần cũ vẫn đang `queued`, lần cũ chuyển sang `superseded` và không chấm nữa. Như vậy một em bấm nộp nhiều lần cũng không ăn hết lượt của ngày hôm sau. Thêm `superseded` vào danh sách giá trị của `status`.
6. Trả về kết quả để UI hiển thị.

**Chạy thử**: `POST /api/run {problemId, language, source, stdin}` gọi `Judge.run` đúng 1 lần, không lưu DB, trả stdout hoặc lỗi.

**Cron**: pg_cron chạy mỗi ngày ngay sau giờ reset quota, gọi `POST /api/judge-queued` (bảo vệ bằng secret header). Route này chấm các bài `queued` hoặc `system_error` theo thứ tự thời gian cho đến khi hết lượt.

**Giới hạn thời gian của function:** Vercel Hobby giới hạn thời gian chạy mỗi request; mỗi lần nộp gọi Judge0 2–3 lần. **Cần kiểm tra** giới hạn hiện tại và chọn cách gọi phù hợp (xem mục 11).

## 8. Đăng nhập

- Không dùng email. Giáo viên tạo tài khoản ở trang admin: server gọi `supabase.auth.admin.createUser` với email giả `<username>@hocsinh.local`, đặt `email_confirm: true` và mật khẩu do giáo viên đặt.
- Form đăng nhập chỉ hỏi **tên đăng nhập** và **mật khẩu**, phía client tự ghép đuôi email.
- Giáo viên đặt lại được mật khẩu cho học sinh. Học sinh không tự đổi mật khẩu (bản đầu).
- Tài khoản giáo viên chỉ có một, gán `role = teacher` thủ công trong DB.

## 9. Giao diện học sinh (hướng B: vui tươi, kiểu trò chơi)

Phong cách: thẻ bo tròn, icon to, màu tươi, nút lớn, chữ dễ đọc. Mọi chữ đều bằng tiếng Việt, xưng "em". Tối ưu cho laptop và máy bàn. Trang chủ vẫn xem được trên điện thoại, nhưng không cần viết code tốt trên điện thoại.

**Phong cách giao diện** (giáo viên muốn trang đẹp như các landing page kiểu QClay; chỉ lấy phong cách, giữ nguyên bố cục đã chốt)
- Màu tươi, tương phản rõ: một màu chính và một màu nhấn, nền sáng gần trắng, thẻ trắng góc bo lớn (`rounded-3xl`).
- Chữ to, tiêu đề đậm: lời chào và tiêu đề trang 28–36px, chữ thường 16–18px. Dùng font có dấu tiếng Việt đẹp (ví dụ Be Vietnam Pro qua `next/font`).
- Chuyển động bằng thư viện `motion`, chỉ dùng ở chỗ tạo cảm giác vui và không cản trở việc làm bài:
  - Các thẻ bài trượt lên lần lượt khi vào trang, rồi nảy nhẹ khi rê chuột.
  - Thanh tiến độ chạy từ 0 khi tải trang.
  - Khi nộp đúng hết test, sao lần lượt bật lên kèm một hiệu ứng ăn mừng ngắn (dưới 1,5 giây).
  - Kết quả từng test hiện ra lần lượt.
- Trang làm bài và trang admin giữ ở mức tối thiểu: không có hiệu ứng trong vùng đề bài và ô code.
- Tôn trọng `prefers-reduced-motion`: nếu máy bật giảm chuyển động thì tắt hết hiệu ứng.

**Trang chủ "Bài tập về nhà"**
- Lời chào "Chào <tên>!" và thanh tiến độ "Tuần này đã xong x/y bài" (tính trên các bài giao có hạn trong tuần).
- Mỗi bài là một thẻ gồm icon tròn có màu, tên bài, hạn nộp và **ngôi sao**: mỗi test đúng là một sao, lấy theo lần nộp tốt nhất. Nút "Bắt đầu" khi chưa làm, "Làm tiếp" khi làm dở; bài xong có dấu tích.
- Bài quá hạn mà chưa xong vẫn hiện, có nhãn "Quá hạn" nhẹ nhàng, vẫn nộp được.

**Trang làm bài**
- Bên trái: đề (markdown) và các test mẫu (input, output mong muốn).
- Bên phải: chọn ngôn ngữ (chỉ những ngôn ngữ bài cho phép), ô code CodeMirror 6 có tô màu cú pháp, code mẫu khởi đầu cho C++ và Python, tự lưu bản nháp vào localStorage.
- Nút **Chạy thử** mở ô nhập input và hiện output. Nút **Nộp bài**.
- Bảng kết quả:
  - Mỗi test một dòng: "Đúng rồi!" / "Kết quả chưa khớp" / "Chạy quá lâu" / "Chương trình bị lỗi khi chạy".
  - Test mẫu hiện thêm input, output mong muốn và output của em. Test ẩn chỉ báo đúng hoặc sai.
  - Lỗi biên dịch: câu thân thiện kèm thông báo của trình biên dịch (rút gọn).
  - Một **câu khích lệ** chọn ngẫu nhiên theo kết quả (mục 10).

**Trang lịch sử nộp:** danh sách các lần nộp (bài, thời gian, số sao, trạng thái); bấm vào thì xem lại code và kết quả.

## 10. Câu khích lệ

Để trong `src/content/encouragements.ts`, phân theo tình huống, mỗi lần chọn ngẫu nhiên một câu:

- `all_passed`: "Chuẩn luôn! Qua hết test rồi." · "Xong bài này rồi. Làm bài tiếp nhé?" · "Code chạy ngon lành. Giỏi đấy!" · "Không sai test nào. Thầy xem chắc vui lắm."
- `partial`: "Qua {passed}/{total} test rồi, còn chút xíu nữa thôi." · "Gần đúng rồi. Có trường hợp nào em chưa tính tới không?" · "Đúng được một nửa rồi đấy. Đọc lại đề thêm lượt nữa xem."
- `none_passed`: "Chưa đúng, nhưng không sao. Ai cũng phải sai vài lần mới ra." · "Thử chạy test mẫu rồi so từng dòng kết quả nhé."
- `compile_error`: "Máy chưa đọc được code của em. Xem lại dòng báo lỗi nhé, hay thiếu dấu ; lắm." · "Chắc thiếu dấu gì đó thôi. Tìm thử xem!"
- `time_limit`: "Code chạy lâu quá rồi. Có vòng lặp nào quên dừng không nhỉ?"
- `many_attempts` (từ lần nộp thứ 3 trở đi của bài đó mà vẫn chưa đúng hết; ưu tiên hơn `partial`, `none_passed`): "Lần thứ {n} rồi, kiên trì ghê! Bí quá thì cứ để đấy, buổi sau mình cùng xem." · "Nghỉ năm phút rồi quay lại, nhiều khi nhìn lại là thấy lỗi ngay."
- `late` (thêm vào sau câu chính khi nộp muộn): "Hơi muộn chút, nhưng vẫn làm là tốt rồi!"

Trạng thái của cả lần nộp: nếu có test bị TLE và không có WA thì dùng `time_limit`; ngược lại tính theo số test đúng.

## 11. Giao diện giáo viên (`/admin`)

Phần này không cần "vui tươi", chỉ cần gọn và nhanh. Ở header luôn hiện **số lượt Judge0 còn lại hôm nay**.

- **Bài tập:** danh sách bài; tạo và sửa bài gồm tiêu đề, đề markdown có xem trước, danh sách test (input, output, đánh dấu test mẫu), ngôn ngữ cho phép, giới hạn thời gian.
- **Giao bài:** tạo bài giao gồm tiêu đề, chọn bài (có thứ tự), chọn học sinh, hạn nộp. Sửa được sau khi tạo.
- **Theo dõi:** chọn một bài giao để xem bảng, mỗi hàng là một học sinh, mỗi cột là một bài. Ô hiện điểm tốt nhất (`2/3`), màu xanh/vàng/xám, đánh dấu nộp muộn. Bấm vào ô thì xem danh sách lần nộp, rồi xem code (chỉ đọc, có tô màu) và kết quả từng test.
- **Dòng tóm tắt cho báo cáo phụ huynh:** mỗi học sinh trong một bài giao có một dòng kèm nút sao chép, ví dụ: `BTVN buổi 3: 3/4 bài đúng hết, 1 bài đúng 2/3 test. Nộp đúng hạn.` Mỗi bài tính theo lần nộp tốt nhất. Nếu lần tốt nhất của một bài là nộp muộn thì ghi rõ, ví dụ `Bài "Chia lấy dư" làm xong sau hạn.`; nếu không có bài nào như vậy thì ghi "Nộp đúng hạn". Bài chưa nộp lần nào ghi "chưa làm".
- **Học sinh:** tạo tài khoản (tên đăng nhập, tên hiển thị, mật khẩu), đặt lại mật khẩu, khóa tài khoản.

## 12. Để builder tự quyết

- Cấu trúc thư mục, thư viện UI (gợi ý: Tailwind + shadcn/ui), thư viện render markdown.
- Gọi Judge0 kiểu đồng bộ (`wait=true`, tuần tự từng test) hay batch rồi poll. Cách nào cũng được, miễn nằm trong giới hạn thời gian function của Vercel và vẫn đếm đúng quota.
- ID ngôn ngữ cụ thể của Judge0 cho C++ (GCC) và Python 3: tra qua `/languages`.
- Chiến lược test tự động. Tối thiểu phải có unit test cho hàm so khớp output, hàm tính trạng thái và chọn câu khích lệ, và phần đếm quota.

## 13. Rủi ro cần kiểm tra sớm (làm thử trước khi code phần chính)

1. RapidAPI có thực sự tính **mỗi lần gọi submission là 1 lượt** không, giờ reset là mấy giờ, và gói miễn phí có bị tính tiền khi vượt giới hạn hay chỉ bị chặn.
2. Thời gian một lần chấm (biên dịch C++ cộng 3 test) so với giới hạn function của Vercel Hobby.
3. **Supabase Free tự tạm dừng project sau một thời gian không hoạt động** (khoảng 1 tuần). Trong thời gian nghỉ học sinh có thể không dùng; cron hằng ngày của pg_cron chạy bên trong DB có thể không đủ giữ project hoạt động. Cần kiểm tra và nếu cần thì thêm một ping định kỳ từ bên ngoài (ví dụ Vercel Cron gọi một route có truy vấn DB).
