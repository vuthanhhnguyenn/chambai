-- Cài đặt hiện test cho từng bài: 'sample' (chỉ test mẫu, như trước), 'all' (mọi test), 'none' (chỉ báo đúng/sai).
alter table public.problems
  add column if not exists test_visibility text not null default 'sample'
  check (test_visibility in ('sample', 'all', 'none'));

-- Dùng cho bộ lọc "đúng hết / chưa đúng hết" ở trang Bài nộp.
alter table public.submissions
  add column if not exists all_passed boolean
  generated always as (status = 'done' and total_count > 0 and passed_count = total_count) stored;

create index if not exists submissions_created_idx on public.submissions (created_at desc);
