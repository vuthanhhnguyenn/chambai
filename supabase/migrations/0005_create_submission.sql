-- Atomically supersede older queued submissions of the same (student, assignment, problem)
-- and insert the new one. A per-key advisory lock serialises concurrent submits, so at most
-- one non-superseded queued row exists afterwards.
create or replace function public.create_submission(
  p_student uuid,
  p_problem uuid,
  p_assignment uuid,
  p_language text,
  p_source text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_total int;
begin
  perform pg_advisory_xact_lock(
    hashtext(p_student::text || '|' || coalesce(p_assignment::text, 'none') || '|' || p_problem::text)
  );

  update public.submissions
     set status = 'superseded'
   where student_id = p_student
     and problem_id = p_problem
     and assignment_id is not distinct from p_assignment
     and status = 'queued';

  select count(*)::int into v_total from public.test_cases where problem_id = p_problem;

  insert into public.submissions (student_id, problem_id, assignment_id, language, source_code, status, total_count)
  values (p_student, p_problem, p_assignment, p_language, p_source, 'queued', v_total)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_submission(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_submission(uuid, uuid, uuid, text, text) to service_role;
