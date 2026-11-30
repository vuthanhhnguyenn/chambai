\set ON_ERROR_STOP on
delete from submissions where student_id = '00000000-0000-0000-0000-0000000000b1';
set role service_role;
do $$
declare
  v uuid;
begin
  v := public.create_submission('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000f1',null,'cpp','x');
  assert public.claim_submission(v, 2, 120) = true, 'first claim from queued wins';
  assert (select status from submissions where id = v) = 'judging', 'now judging';
  assert public.claim_submission(v, 2, 120) = false, 'second claim while fresh judging loses';
  -- stale judging can be re-claimed
  update submissions set judging_started_at = now() - interval '3 minutes' where id = v;
  assert public.claim_submission(v, 2, 120) = true, 'stale judging re-claimed';
  assert public.claim_submission(v, 2, 120) = false, 'and is fresh again';
  -- system_error is claimable, done / superseded / compile_error are not
  update submissions set status = 'system_error' where id = v;
  assert public.claim_submission(v, 2, 120) = true, 'system_error claimable';
  update submissions set status = 'done' where id = v;
  assert public.claim_submission(v, 2, 120) = false, 'done not claimable';
  update submissions set status = 'superseded' where id = v;
  assert public.claim_submission(v, 2, 120) = false, 'superseded not claimable';
  update submissions set status = 'queued' where id = v;
  assert public.claim_submission(v, 5, 120) = true, 'queued claimable';
  assert (select total_count from submissions where id = v) = 5, 'total_count set';
end $$;
reset role;
create or replace function pg_temp.denied(stmt text) returns boolean language plpgsql as $$
begin execute stmt; return false;
exception when insufficient_privilege then return true; end $$;
grant execute on function pg_temp.denied(text) to public;
set role authenticated;
do $$ begin
  assert pg_temp.denied($q$select public.claim_submission('00000000-0000-0000-0000-0000000000e1', 1, 1)$q$), 'authenticated denied';
end $$;
reset role;
set role anon;
do $$ begin
  assert pg_temp.denied($q$select public.claim_submission('00000000-0000-0000-0000-0000000000e1', 1, 1)$q$), 'anon denied';
end $$;
reset role;
delete from submissions where student_id = '00000000-0000-0000-0000-0000000000b1';
select 'claim_submission ok' as result;
