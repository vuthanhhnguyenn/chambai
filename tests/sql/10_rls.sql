-- RLS assertions. Helper acts as a user via the JWT sub claim.
\set ta '00000000-0000-0000-0000-0000000000a1'
\set tb '00000000-0000-0000-0000-0000000000b1'
\set tt '00000000-0000-0000-0000-00000000000a'

-- hs_a
set role authenticated;
select set_config('request.jwt.claim.sub', :'ta', false);
do $$ begin
  assert (select count(*) from test_cases) = 0, 'student cannot read test_cases';
  assert (select count(*) from problems) = 1, 'hs_a sees exactly 1 problem (P1 only, not seed)';
  assert (select count(*) from assignments) = 1, 'hs_a sees own assignment';
  assert (select count(*) from submissions) = 1, 'hs_a sees own submission';
  assert (select count(*) from submission_results) = 2, 'hs_a sees own results';
  assert (select count(*) from profiles) = 1, 'student sees only own profile';
  assert (select count(*) from judge_usage) = 0, 'student cannot read judge_usage';
end $$;

do $$ begin
  begin
    insert into submissions(student_id, problem_id, assignment_id, language, source_code)
      values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1',
              '00000000-0000-0000-0000-0000000000d1', 'cpp', 'x');
    raise exception 'ASSERT FAIL: student inserted a submission';
  exception when insufficient_privilege then null;
  end;
end $$;

do $$ declare n int; begin
  update profiles set role = 'teacher' where id = '00000000-0000-0000-0000-0000000000a1';
  get diagnostics n = row_count;
  assert n = 0, 'student update on profiles must affect 0 rows, got ' || n;
  update submissions set status = 'queued' where true;
  get diagnostics n = row_count;
  assert n = 0, 'student update on submissions must affect 0 rows';
  delete from submissions where true;
  get diagnostics n = row_count;
  assert n = 0, 'student delete on submissions must affect 0 rows';
end $$;

-- hs_b
select set_config('request.jwt.claim.sub', :'tb', false);
do $$ begin
  assert (select count(*) from problems) = 0, 'hs_b sees no problems';
  assert (select count(*) from assignments) = 0, 'hs_b sees no assignments';
  assert (select count(*) from submissions) = 0, 'hs_b does not see hs_a submissions';
  assert (select count(*) from submission_results) = 0, 'hs_b does not see hs_a results';
end $$;

-- anon
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from problems) = 0, 'anon sees no problems';
  assert (select count(*) from profiles) = 0, 'anon sees no profiles';
end $$;

-- teacher
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'tt', false);
do $$ begin
  assert public.is_teacher(), 'teacher is_teacher()';
  assert (select count(*) from test_cases where problem_id = '00000000-0000-0000-0000-0000000000f1') = 2, 'teacher reads both test cases';
  assert (select count(*) from profiles) = 3, 'teacher reads all profiles';
  assert (select count(*) from submissions) = 1, 'teacher reads submissions';
  assert (select count(*) from submission_results) = 2, 'teacher reads results';
  assert (select count(*) from assignment_students) = 1, 'teacher reads assignment_students';
  insert into assignments(title) values ('by teacher');
  update problems set title = 'P1 renamed' where id = '00000000-0000-0000-0000-0000000000f1';
  assert (select title from problems where id = '00000000-0000-0000-0000-0000000000f1') = 'P1 renamed', 'teacher can update';
  delete from assignments where title = 'by teacher';
end $$;
select set_config('request.jwt.claim.sub', :'ta', false);
do $$ begin assert not public.is_teacher(), 'student is not teacher'; end $$;
reset role;

-- role of hs_a really unchanged (as superuser)
do $$ begin
  assert (select role from profiles where id = '00000000-0000-0000-0000-0000000000a1') = 'student', 'role unchanged';
end $$;
select 'rls ok' as result;
