-- is_teacher(): security definer so policies on profiles do not recurse.
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'teacher'
  );
$$;

-- Atomic reservation: adds p_n only when count + p_n <= p_limit (also on the day's first insert).
create or replace function public.try_reserve_quota(p_n int, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count int;
begin
  if p_n is null or p_n < 0 then
    raise exception 'p_n must be >= 0';
  end if;
  insert into public.judge_usage as ju (day, count)
  select (now() at time zone 'utc')::date, p_n
  where p_n <= p_limit
  on conflict (day) do update
    set count = ju.count + p_n
    where ju.count + p_n <= p_limit
  returning ju.count into v_count;
  return v_count is not null;
end;
$$;

create or replace function public.refund_quota(p_n int)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.judge_usage
     set count = greatest(count - greatest(p_n, 0), 0)
   where day = (now() at time zone 'utc')::date;
$$;

create or replace function public.set_quota_exhausted(p_limit int)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.judge_usage (day, count)
  values ((now() at time zone 'utc')::date, p_limit)
  on conflict (day) do update set count = excluded.count;
$$;

create or replace function public.quota_used_today()
returns int
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select count from public.judge_usage where day = (now() at time zone 'utc')::date), 0);
$$;

-- Only the server (service_role) may touch quota.
revoke all on function public.try_reserve_quota(int, int) from public, anon, authenticated;
revoke all on function public.refund_quota(int) from public, anon, authenticated;
revoke all on function public.set_quota_exhausted(int) from public, anon, authenticated;
revoke all on function public.quota_used_today() from public, anon, authenticated;
grant execute on function public.try_reserve_quota(int, int) to service_role;
grant execute on function public.refund_quota(int) to service_role;
grant execute on function public.set_quota_exhausted(int) to service_role;
grant execute on function public.quota_used_today() to service_role;

-- is_teacher() is used by RLS policies evaluated as anon/authenticated.
revoke all on function public.is_teacher() from public;
grant execute on function public.is_teacher() to anon, authenticated, service_role;
