# HANDOFF: web chấm bài (làm tiếp ở agent khác)

Ngày: 2026-11-30. Repo: `/home/claude/web-cham-bai`, nhánh `build/web-cham-bai` (base main 461d329). Chưa merge, chưa push.

## Dự án
Web chấm bài riêng cho học sinh của Vũ Thành Nguyên (gia sư Tin/Lý, Hà Nội). Học sinh xem BTVN, viết code C++/Python, nộp, xem kết quả từng test và lịch sử. Giáo viên tạo bài và test, giao BTVN có hạn nộp, xem bài và code từng em, quản lý tài khoản, xem quota Judge0 còn lại, copy một dòng báo phụ huynh ("hoàn thành BTVN"). Gần như miễn phí: Supabase, Vercel, Judge0 CE trên RapidAPI (free 50 lượt/ngày). Giao diện thân thiện trẻ em (hướng B: vui, sao, thanh tiến độ, motion, font Be Vietnam Pro, màu tím/xanh ngọc/hổ phách). Trả lời tiếng Việt, ngắn gọn.

Tài liệu bắt buộc đọc:
- Spec: `docs/superpowers/specs/2026-11-30-web-cham-bai-design.md`
- Plan 15 task: `docs/superpowers/plans/2026-11-30-web-cham-bai.md` (có Global Constraints và Review Focus)
- Sổ SDD: `.superpowers/sdd/2026-11-30-web-cham-bai/progress.md` (git-ignored; có rulings R1-R13 và các lỗi nhỏ cần xử lý), brief từng task `task-N-brief.md`, báo cáo `task-N-report.md`.

## Công nghệ
Next.js 16 (App Router, `proxy.ts` thay middleware), TypeScript, Tailwind, shadcn (copy tay, KHÔNG chạy `shadcn add`), Supabase (Auth giả email `<username>@hocsinh.local`, username `^[a-z0-9_]{3,20}$`, RLS, hàm SECURITY DEFINER), Judge0 qua adapter `Judge` (có FakeJudge), Vercel Cron, Vitest, Playwright, CodeMirror 6, react-markdown, motion.

## Tiến độ
- Task 1-7 XONG và đã commit: scaffold; schema/RLS/quota (migration 0001-0003); auth; hàm chấm thuần; judge adapter + quota; nộp/chấm/chạy thử (migration 0004 compile_output, 0005 create_submission có advisory lock, 0006 claim_submission nguyên tử); cron `/api/judge-queued`.
- Task 8-10 XONG (commit 9b7437a, f65b270, 791cbba; chỉ chạy typecheck).
- Task 11-14 (admin: học sinh, soạn bài, giao BTVN, theo dõi/chấm lại/câu phụ huynh): đã giao 1 agent gộp lúc 10:27, có thể đang dở hoặc xong. Kiểm tra `git log` (tìm commit 'feat(admin)...') và `.superpowers/sdd/2026-11-30-web-cham-bai/task-11-14-report.md`. Nếu thiếu task nào thì làm tiếp theo brief `task-N-brief.md`.
- Task 15 CHƯA LÀM: README/triển khai (xem mục 'Việc còn lại').
- Brief mỗi task tạo bằng: `bash <SDD skill>/scripts/task-brief <plan> N`, hoặc đọc thẳng mục "Task N" trong plan.

## Quy tắc đã chốt với người dùng
- Quota gần hết: chỉ dùng sonnet/haiku, không review từng task, không chạy test liên tục; cuối cùng chạy ĐÚNG MỘT lần `npm test` (gộp `npm run typecheck`).
- Không merge, không push khi chưa được người dùng cho phép. Bàn giao dạng zip.
- Mỗi commit kết thúc bằng:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L3BFxHgMoABHaWtL86J1ud`

## Những gì KHÔNG chạy được ở môi trường này (phải báo trung thực)
- Không có Docker nên không có `supabase start`: các test tích hợp TS (`tests/integration/*.int.test.ts`) và Playwright e2e đã viết nhưng CHƯA từng chạy. Người dùng chạy: `npx supabase start && npm run test:int && npm run test:e2e`.
- SQL đã kiểm bằng Postgres 16 cục bộ (`npm run test:sql`), pass đến migration 0006.
- Chưa chạy spike Judge0 (cần RapidAPI key). Chưa deploy (cần Supabase project, Vercel).
- Người dùng cần chuẩn bị: RapidAPI key, project Supabase (TẮT sign-up trên dashboard), Vercel, chạy `scripts/create-teacher.ts` để tạo tài khoản giáo viên, biến môi trường (xem `.env.example`, có `CRON_SECRET`).

## Việc còn lại sau Task 15
1. Chạy một lần `npm test` và `npm run typecheck`, sửa lỗi nếu có.
2. Nếu còn quota: review toàn nhánh; xử lý các lỗi nhỏ trong sổ ("minor (deferred)"), đáng chú ý: stdin >64KB báo nhầm câu "Code dài quá rồi"; `/api/run` chưa kiểm quyền truy cập bài; hạn xử lý chấm kẹt 120 s.
3. Xác nhận với người dùng câu báo mới agent tự thêm: "Máy chấm đang trục trặc. Bài của em sẽ được chấm lại sau nhé."
4. README: tắt sign-up trên Supabase hosted, ghi chú default privileges, cách chạy các test chưa chạy, hướng dẫn spike Judge0.
5. Đóng gói zip, gửi người dùng, báo cáo trung thực phần đã chạy và chưa chạy.

## Cách làm tiếp (cho agent mới)
1. `cd /home/claude/web-cham-bai && git log --oneline | head -20 && git status` để biết chính xác đang ở đâu. Tin git và sổ `progress.md` hơn bản tóm tắt này.
2. Làm các task còn thiếu theo `task-N-brief.md` (trích từ plan). Mỗi task một commit, kèm hai dòng trailer ở trên. Không chạy test trong lúc code; cuối cùng chạy MỘT lần `npm run typecheck && npm test`.
3. Task 15: viết README (cài đặt, biến môi trường trong `.env.example`, tạo project Supabase và chạy migration 0001-0006 + seed, TẮT sign-up, tạo giáo viên bằng `scripts/create-teacher.ts`, RapidAPI key, spike Judge0, Vercel + cron `5 0 * * *` và `CRON_SECRET`, cách chạy test tích hợp/e2e).
4. Đóng gói: `zip -r web-cham-bai.zip web-cham-bai -x '*/node_modules/*' '*/.next/*'` rồi gửi người dùng.
5. Báo cáo trung thực: đã chạy gì (test:sql, unit 79/79 đến Task 7, typecheck), chưa chạy gì (test tích hợp, e2e, spike, deploy, và code Task 8-14 chưa review).
