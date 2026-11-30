\set ON_ERROR_STOP on
-- create_submission: supersede older queued, total_count = current tests, service_role only.
delete from submissions where student_id = '00000000-0000-0000-0000-0000000000b1';
set role service_role;
do $$
declare
  s uuid := '00000000-0000-0000-0000-0000000000b1';
  p uuid := '00000000-0000-0000-0000-0000000000f1';
  a uuid := '00000000-0000-0000-0000-0000000000d1';
  id1 uuid; id2 uuid; id3 uuid; id4 uuid;
begin
  id1 := public.create_submission(s, p, a, 'cpp', 'one');
  assert (select status from submissions where id = id1) = 'queued', 'first is queued';
  assert (select total_count from submissions where id = id1) = 2, 'total_count = number of tests (2)';

  id2 := public.create_submission(s, p, a, 'python', 'two');
  assert (select status from submissions where id = id1) = 'superseded', 'older queued superseded';
  assert (select status from submissions where id = id2) = 'queued', 'newer queued';
  assert (select language from submissions where id = id2) = 'python', 'language stored';

  -- a null assignment is a separate key, and does not touch the assigned one
  id3 := public.create_submission(s, p, null, 'cpp', 'three');
  assert (select status from submissions where id = id2) = 'queued', 'other key untouched';
  id4 := public.create_submission(s, p, null, 'cpp', 'four');
  assert (select status from submissions where id = id3) = 'superseded', 'null-assignment key supersedes itself';
  assert (select count(*) from submissions where student_id = s and status = 'queued') = 2, 'one queued per key';

  -- judged submissions are never superseded; total_count follows current test count
  update submissions set status = 'done' where id = id2;
  insert into test_cases(problem_id, ord, input, expected_output) values (p, 3, '', '');
  id1 := public.create_submission(s, p, a, 'cpp', 'five');
  assert (select status from submissions where id = id2) = 'done', 'done not superseded';
  assert (select total_count from submissions where id = id1) = 3, 'total_count follows tests (3)';
  -- other students never touched
  assert (select status from submissions where id = '00000000-0000-0000-0000-0000000000e1') = 'done', 'other student untouched';
end $$;
reset role;
delete from test_cases where problem_id = '00000000-0000-0000-0000-0000000000f1' and ord = 3;

-- authenticated / anon cannot execute it
create or replace function pg_temp.denied(stmt text) returns boolean language plpgsql as $$
begin execute stmt; return false;
exception when insufficient_privilege then return true; end $$;
grant execute on function pg_temp.denied(text) to public;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  assert pg_temp.denied($q$select public.create_submission('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000f1',null,'cpp','x')$q$), 'authenticated denied';
end $$;
reset role;
set role anon;
do $$ begin
  assert pg_temp.denied($q$select public.create_submission('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000f1',null,'cpp','x')$q$), 'anon denied';
end $$;
reset role;
delete from submissions where student_id = '00000000-0000-0000-0000-0000000000b1';
select 'create_submission ok' as result;
