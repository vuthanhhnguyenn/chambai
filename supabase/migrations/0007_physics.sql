-- Physics ("Học Lý") module: quizzes, questions (MCQ / fill-in-the-blank), assignments, submissions.

create table public.physics_quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description_md text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.physics_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.physics_quizzes(id) on delete cascade,
  ord int not null default 0,
  kind text not null check (kind in ('mcq', 'fill')),
  prompt_md text not null default '',
  note_md text not null default '',
  image_url text,
  options jsonb not null default '[]'::jsonb,
  correct_answer text not null default '',
  explanation_md text not null default ''
);
create index physics_questions_quiz_idx on public.physics_questions (quiz_id, ord);

create table public.physics_assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  quiz_id uuid not null references public.physics_quizzes(id) on delete cascade,
  due_at timestamptz,
  max_attempts int check (max_attempts is null or max_attempts >= 1),
  created_at timestamptz not null default now()
);

create table public.physics_assignment_students (
  assignment_id uuid not null references public.physics_assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  primary key (assignment_id, student_id)
);
create index physics_assignment_students_student_idx on public.physics_assignment_students (student_id);

create table public.physics_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  assignment_id uuid not null references public.physics_assignments(id) on delete cascade,
  quiz_id uuid not null references public.physics_quizzes(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  results jsonb not null default '{}'::jsonb,
  correct_count int not null default 0,
  total_count int not null default 0,
  created_at timestamptz not null default now()
);
create index physics_submissions_student_assignment_idx
  on public.physics_submissions (student_id, assignment_id, created_at desc);

alter table public.physics_quizzes enable row level security;
alter table public.physics_questions enable row level security;
alter table public.physics_assignments enable row level security;
alter table public.physics_assignment_students enable row level security;
alter table public.physics_submissions enable row level security;

-- Teachers: full access everywhere.
create policy teacher_all on public.physics_quizzes for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.physics_questions for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.physics_assignments for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.physics_assignment_students for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.physics_submissions for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());

-- Students: read-only, scoped. physics_questions has no student policy so correct_answer stays hidden.
create policy student_select_assigned on public.physics_quizzes for select to authenticated
  using (exists (
    select 1
    from public.physics_assignments pa
    join public.physics_assignment_students s on s.assignment_id = pa.id
    where pa.quiz_id = physics_quizzes.id and s.student_id = auth.uid()
  ));

create policy student_select_assigned on public.physics_assignments for select to authenticated
  using (exists (
    select 1 from public.physics_assignment_students s
    where s.assignment_id = physics_assignments.id and s.student_id = auth.uid()
  ));

create policy student_select_own on public.physics_assignment_students for select to authenticated
  using (student_id = auth.uid());

create policy student_select_own on public.physics_submissions for select to authenticated
  using (student_id = auth.uid());
