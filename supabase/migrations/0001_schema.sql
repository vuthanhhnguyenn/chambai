-- Schema: see docs/superpowers/specs/2026-11-30-web-cham-bai-design.md section 6.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null,
  role text not null check (role in ('teacher', 'student')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.problems (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  statement_md text not null default '',
  sample_tests jsonb not null default '[]'::jsonb,
  languages text[] not null default array['cpp', 'python'],
  time_limit_ms int not null default 1000,
  memory_limit_kb int not null default 262144,
  tests_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint problems_languages_valid check (languages <@ array['cpp', 'python']::text[])
);

create table public.test_cases (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  ord int not null,
  input text not null default '',
  expected_output text not null default '',
  is_sample boolean not null default false
);
create index test_cases_problem_idx on public.test_cases (problem_id, ord);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  due_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.assignment_problems (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  problem_id uuid not null references public.problems(id) on delete cascade,
  ord int not null default 0,
  primary key (assignment_id, problem_id)
);
create index assignment_problems_problem_idx on public.assignment_problems (problem_id);

create table public.assignment_students (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  primary key (assignment_id, student_id)
);
create index assignment_students_student_idx on public.assignment_students (student_id);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  problem_id uuid not null references public.problems(id) on delete cascade,
  assignment_id uuid references public.assignments(id) on delete cascade,
  language text not null check (language in ('cpp', 'python')),
  source_code text not null,
  status text not null default 'queued'
    check (status in ('queued', 'judging', 'done', 'compile_error', 'system_error', 'superseded')),
  passed_count int not null default 0,
  total_count int not null default 0,
  created_at timestamptz not null default now(),
  judged_at timestamptz
);
create index submissions_student_assignment_problem_idx
  on public.submissions (student_id, assignment_id, problem_id, created_at desc);
create index submissions_status_created_idx on public.submissions (status, created_at);

create table public.submission_results (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  test_case_id uuid references public.test_cases(id) on delete set null,
  verdict text not null check (verdict in ('AC', 'WA', 'TLE', 'RE')),
  time_ms int,
  memory_kb int,
  actual_output text
);
create index submission_results_submission_idx on public.submission_results (submission_id);

create table public.judge_usage (
  day date primary key,
  count int not null default 0 check (count >= 0)
);
