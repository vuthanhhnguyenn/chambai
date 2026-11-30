-- Atomic claim for grading: queued/system_error always, judging only when the previous grader is stale.
alter table public.submissions add column judging_started_at timestamptz;

create or replace function public.claim_submission(p_id uuid, p_total int, p_stale_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  update public.submissions
     set status = 'judging',
         judging_started_at = now(),
         total_count = p_total,
         passed_count = 0,
         compile_output = null
   where id = p_id
     and (
       status in ('queued', 'system_error')
       or (status = 'judging'
           and (judging_started_at is null
                or judging_started_at < now() - make_interval(secs => p_stale_seconds)))
     )
  returning id into v_id;
  return v_id is not null;
end;
$$;

revoke all on function public.claim_submission(uuid, int, int) from public, anon, authenticated;
grant execute on function public.claim_submission(uuid, int, int) to service_role;
