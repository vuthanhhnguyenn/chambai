-- Compile / syntax error text shown to the student (server truncates to 4000 chars).
alter table public.submissions add column compile_output text;
