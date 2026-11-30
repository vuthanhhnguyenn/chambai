-- Ensure optional columns exist if an earlier 0007_physics.sql draft was applied.
alter table public.physics_questions
  add column if not exists note_md text not null default '';

alter table public.physics_assignments
  add column if not exists max_attempts int check (max_attempts is null or max_attempts >= 1);

-- Atomically check assignment membership, max_attempts, and record a physics submission.
create or replace function public.submit_physics_attempt(
  p_student uuid,
  p_assignment uuid,
  p_quiz uuid,
  p_answers jsonb,
  p_results jsonb,
  p_correct_count int,
  p_total_count int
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
    total_count
  )
  values (
    p_student,
    p_assignment,
    p_quiz,
    coalesce(p_answers, '{}'::jsonb),
    coalesce(p_results, '{}'::jsonb),
    p_correct_count,
    p_total_count
  )
  returning sub.id, sub.created_at
    into v_id, v_created;

  return query select v_id, v_created, v_used + 1, v_max;
end;
$$;

revoke all on function public.submit_physics_attempt(uuid, uuid, uuid, jsonb, jsonb, int, int) from public, anon, authenticated;
grant execute on function public.submit_physics_attempt(uuid, uuid, uuid, jsonb, jsonb, int, int) to service_role;
