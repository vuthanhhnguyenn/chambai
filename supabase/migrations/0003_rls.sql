alter table public.profiles enable row level security;
alter table public.problems enable row level security;
alter table public.test_cases enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_problems enable row level security;
alter table public.assignment_students enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_results enable row level security;
alter table public.judge_usage enable row level security;

-- Teachers: full access everywhere.
create policy teacher_all on public.profiles for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.problems for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.test_cases for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.assignments for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.assignment_problems for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.assignment_students for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.submissions for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.submission_results for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.judge_usage for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());

-- Students: read-only, scoped. No insert/update/delete policies exist for them,
-- and test_cases / judge_usage have no student policy at all.
create policy student_select_own on public.profiles for select to authenticated
  using (id = auth.uid());

create policy student_select_assigned on public.problems for select to authenticated
  using (exists (
    select 1
    from public.assignment_problems ap
    join public.assignment_students s on s.assignment_id = ap.assignment_id
    where ap.problem_id = problems.id and s.student_id = auth.uid()
  ));

create policy student_select_assigned on public.assignments for select to authenticated
  using (exists (
    select 1 from public.assignment_students s
    where s.assignment_id = assignments.id and s.student_id = auth.uid()
  ));

create policy student_select_assigned on public.assignment_problems for select to authenticated
  using (exists (
    select 1 from public.assignment_students s
    where s.assignment_id = assignment_problems.assignment_id and s.student_id = auth.uid()
  ));

create policy student_select_own on public.assignment_students for select to authenticated
  using (student_id = auth.uid());

create policy student_select_own on public.submissions for select to authenticated
  using (student_id = auth.uid());

create policy student_select_own on public.submission_results for select to authenticated
  using (exists (
    select 1 from public.submissions sub
    where sub.id = submission_results.submission_id and sub.student_id = auth.uid()
  ));
