-- Two sample problems, 3 tests each (1 sample). No dependency on auth users.
do $$
declare
  p1 uuid := gen_random_uuid();
  p2 uuid := gen_random_uuid();
begin
  insert into public.problems (id, title, statement_md, sample_tests) values
    (p1, 'Tính tổng hai số',
     E'Cho hai số nguyên `a` và `b`. In ra tổng `a + b`.\n\n**Input:** một dòng chứa hai số nguyên `a`, `b`.\n\n**Output:** một số nguyên là tổng của `a` và `b`.',
     '[{"input": "1 2\n", "output": "3\n"}]'::jsonb),
    (p2, 'Chia lấy dư',
     E'Cho hai số nguyên dương `a` và `b`. In ra số dư của phép chia `a` cho `b`.\n\n**Input:** một dòng chứa hai số nguyên dương `a`, `b`.\n\n**Output:** một số nguyên là `a mod b`.',
     '[{"input": "10 3\n", "output": "1\n"}]'::jsonb);

  insert into public.test_cases (problem_id, ord, input, expected_output, is_sample) values
    (p1, 1, E'1 2\n', E'3\n', true),
    (p1, 2, E'-5 5\n', E'0\n', false),
    (p1, 3, E'1000000000 2000000000\n', E'3000000000\n', false),
    (p2, 1, E'10 3\n', E'1\n', true),
    (p2, 2, E'7 7\n', E'0\n', false),
    (p2, 3, E'1000000007 13\n', E'6\n', false);
end $$;
