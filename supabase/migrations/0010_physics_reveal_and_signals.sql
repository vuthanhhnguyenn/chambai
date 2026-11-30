-- Học Lý: chế độ hiện đáp án + tín hiệu làm bài (chỉ giáo viên đọc).
alter table public.physics_assignments
  add column if not exists reveal_mode text not null default 'after_attempts'
  check (reveal_mode in ('after_submit', 'after_due', 'after_attempts', 'never'));

alter table public.physics_questions
  add column if not exists min_seconds int null
  check (min_seconds is null or min_seconds between 1 and 600);

alter table public.physics_submissions
  add column if not exists signals jsonb not null default '{}'::jsonb,
  add column if not exists flags jsonb not null default '[]'::jsonb,
  add column if not exists suspicion int not null default 0;

drop function if exists public.submit_physics_attempt(uuid, uuid, uuid, jsonb, jsonb, int, int);

create or replace function public.submit_physics_attempt(
  p_student uuid,
  p_assignment uuid,
  p_quiz uuid,
  p_answers jsonb,
  p_results jsonb,
  p_correct_count int,
  p_total_count int,
  p_signals jsonb,
  p_flags jsonb,
  p_suspicion int
)
returns table(submission_id uuid, created_at timestamptz, attempts_used int, max_attempts int)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_created timestamptz;
  v_max int;
  v_used int;
begin
  perform pg_advisory_xact_lock(hashtext('physics|' || p_student::text || '|' || p_assignment::text));

  if not exists (
    select 1
    from public.physics_assignment_students s
    where s.assignment_id = p_assignment
      and s.student_id = p_student
  ) then
    raise exception 'NOT_ASSIGNED';
  end if;

  select a.max_attempts
    into v_max
  from public.physics_assignments a
  where a.id = p_assignment;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  select count(*)::int
    into v_used
  from public.physics_submissions sub
  where sub.assignment_id = p_assignment
    and sub.student_id = p_student;

  if v_max is not null and v_used >= v_max then
    raise exception 'MAX_ATTEMPTS_REACHED:%/%', v_used, v_max;
  end if;

  insert into public.physics_submissions as sub (
    student_id,
    assignment_id,
    quiz_id,
    answers,
    results,
    correct_count,
    total_count,
    signals,
    flags,
    suspicion
  )
  values (
    p_student,
    p_assignment,
    p_quiz,
    coalesce(p_answers, '{}'::jsonb),
    coalesce(p_results, '{}'::jsonb),
    p_correct_count,
    p_total_count,
    coalesce(p_signals, '{}'::jsonb),
    coalesce(p_flags, '[]'::jsonb),
    greatest(0, least(2, coalesce(p_suspicion, 0)))
  )
  returning sub.id, sub.created_at
    into v_id, v_created;

  return query select v_id, v_created, v_used + 1, v_max;
end;
$$;

revoke all on function public.submit_physics_attempt(uuid, uuid, uuid, jsonb, jsonb, int, int, jsonb, jsonb, int) from public, anon, authenticated;
grant execute on function public.submit_physics_attempt(uuid, uuid, uuid, jsonb, jsonb, int, int, jsonb, jsonb, int) to service_role;

-- Học sinh không được đọc signals/flags/suspicion. Quyền cột không có tác dụng khi
-- bảng còn quyền select cả bảng (0009), nên thu hồi cả bảng rồi cấp lại từng cột.
-- Cột mới thêm sau này phải được cấp select riêng nếu phía học sinh cần đọc.
revoke select on public.physics_submissions from authenticated;
revoke select (signals, flags, suspicion) on public.physics_submissions from authenticated;
grant select (id, student_id, assignment_id, quiz_id, answers, results, correct_count, total_count, created_at)
  on public.physics_submissions to authenticated;
