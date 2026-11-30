-- Fixtures (run as superuser). Fixed UUIDs so the assertions can impersonate users.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'teacher@x.local'),
  ('00000000-0000-0000-0000-0000000000a1', 'hs_a@x.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'hs_b@x.local');

insert into profiles(id, username, display_name, role) values
  ('00000000-0000-0000-0000-00000000000a', 'gv', 'Thầy', 'teacher'),
  ('00000000-0000-0000-0000-0000000000a1', 'hs_a', 'A', 'student'),
  ('00000000-0000-0000-0000-0000000000b1', 'hs_b', 'B', 'student');

insert into problems(id, title, statement_md, sample_tests) values
  ('00000000-0000-0000-0000-0000000000f1', 'P1', 'x', '[{"input":"1 2","output":"3"}]');
insert into test_cases(id, problem_id, ord, input, expected_output, is_sample) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1', 1, '1 2', '3', true),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000f1', 2, '5 7', '12', false);
insert into assignments(id, title) values ('00000000-0000-0000-0000-0000000000d1', 'A1');
insert into assignment_problems(assignment_id, problem_id, ord) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000f1', 1);
insert into assignment_students(assignment_id, student_id) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1');
insert into submissions(id, student_id, problem_id, assignment_id, language, source_code, status, passed_count, total_count) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000d1', 'cpp', 'int main(){}', 'done', 2, 2);
insert into submission_results(submission_id, test_case_id, verdict) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1', 'AC'),
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', 'AC');
