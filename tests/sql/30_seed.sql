do $$ declare r record; begin
  assert (select count(*) from problems where title in ('Tính tổng hai số', 'Chia lấy dư')) = 2, 'two seed problems';
  for r in select id, title from problems where title in ('Tính tổng hai số', 'Chia lấy dư') loop
    assert (select count(*) from test_cases where problem_id = r.id) = 3, r.title || ': 3 tests';
    assert (select count(*) from test_cases where problem_id = r.id and is_sample) = 1, r.title || ': 1 sample';
    assert (select sample_tests from problems where id = r.id) =
           (select jsonb_agg(jsonb_build_object('input', input, 'output', expected_output) order by ord)
              from test_cases where problem_id = r.id and is_sample), r.title || ': sample_tests matches';
  end loop;
end $$;
select 'seed ok' as result;
