\set ON_ERROR_STOP on
delete from judge_usage;
set role service_role;
do $$ begin
  assert public.try_reserve_quota(3, 5) = true, 'reserve 3/5';
  assert public.try_reserve_quota(3, 5) = false, 'reserve 3 more of 5 must fail';
  assert public.try_reserve_quota(2, 5) = true, 'reserve 2 more = 5';
  assert public.quota_used_today() = 5, 'used = 5';
  assert public.try_reserve_quota(1, 5) = false, 'full';
  assert public.quota_used_today() = 5, 'still 5';
end $$;

-- refund never below zero
do $$ begin
  perform public.refund_quota(2);
  assert public.quota_used_today() = 3, 'refund 2 -> 3';
  perform public.refund_quota(10);
  assert public.quota_used_today() = 0, 'refund 10 -> 0, not negative';
end $$;

-- first insert of the day respects the limit
reset role;
delete from judge_usage;
set role service_role;
do $$ begin
  assert public.try_reserve_quota(60, 50) = false, 'p_n > p_limit on empty day returns false';
  assert public.quota_used_today() = 0, 'count stays 0';
  assert (select count(*) from judge_usage) = 0, 'no row created by failed first reserve';
  assert public.try_reserve_quota(50, 50) = true, 'exactly the limit is allowed';
end $$;

-- set_quota_exhausted
do $$ begin
  perform public.refund_quota(50);
  perform public.set_quota_exhausted(50);
  assert public.quota_used_today() = 50, 'set_quota_exhausted sets count = limit';
  assert public.try_reserve_quota(1, 50) = false, 'exhausted blocks reserve';
end $$;

-- quota_used_today on an empty day
reset role;
delete from judge_usage;
set role service_role;
do $$ begin assert public.quota_used_today() = 0, 'empty day -> 0'; end $$;

-- day key is UTC date
reset role;
do $$ begin
  perform public.try_reserve_quota(1, 5);
  assert (select day from judge_usage) = (now() at time zone 'utc')::date, 'day is UTC date';
end $$;

-- authenticated / anon: permission denied on all four functions
create or replace function pg_temp.denied(stmt text) returns boolean language plpgsql as $$
begin execute stmt; return false;
exception when insufficient_privilege then return true; end $$;
grant execute on function pg_temp.denied(text) to public;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);  -- even a teacher
do $$ begin
  assert pg_temp.denied('select public.try_reserve_quota(1, 5)'), 'authenticated try_reserve_quota denied';
  assert pg_temp.denied('select public.refund_quota(1)'), 'authenticated refund_quota denied';
  assert pg_temp.denied('select public.set_quota_exhausted(5)'), 'authenticated set_quota_exhausted denied';
  assert pg_temp.denied('select public.quota_used_today()'), 'authenticated quota_used_today denied';
end $$;
reset role;
set role anon;
do $$ begin
  assert pg_temp.denied('select public.try_reserve_quota(1, 5)'), 'anon try_reserve_quota denied';
  assert pg_temp.denied('select public.refund_quota(1)'), 'anon refund_quota denied';
  assert pg_temp.denied('select public.set_quota_exhausted(5)'), 'anon set_quota_exhausted denied';
  assert pg_temp.denied('select public.quota_used_today()'), 'anon quota_used_today denied';
end $$;
reset role;
select 'quota ok' as result;
