-- Cấp quyền bảng cho module Học Lý (project Supabase mới không tự cấp).
-- Học sinh/giáo viên (authenticated) bị RLS giới hạn; service_role dùng ở server.
grant usage on schema public to service_role, authenticated;

grant all on public.physics_quizzes, public.physics_questions, public.physics_assignments,
  public.physics_assignment_students, public.physics_submissions to service_role;

grant select, insert, update, delete on public.physics_quizzes, public.physics_questions,
  public.physics_assignments, public.physics_assignment_students, public.physics_submissions
  to authenticated;
