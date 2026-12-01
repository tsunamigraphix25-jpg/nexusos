-- NexusOS Academic Command Centre: courses, syllabus topics and assessments
-- Existing learning_entries are intentionally preserved.

create table if not exists public.academic_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_code text not null,
  title text not null,
  credit_units numeric(4,1) not null default 1 check (credit_units > 0),
  semester text,
  academic_year text,
  status text not null default 'active' check (status in ('active','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, course_code)
);
create index if not exists academic_courses_user_idx on public.academic_courses(user_id,status);
alter table public.academic_courses enable row level security;
drop policy if exists "Users manage own academic courses" on public.academic_courses;
create policy "Users manage own academic courses" on public.academic_courses
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select,insert,update,delete on public.academic_courses to authenticated;
drop trigger if exists set_academic_courses_updated_at on public.academic_courses;
create trigger set_academic_courses_updated_at before update on public.academic_courses
  for each row execute function public.set_productivity_updated_at();

create table if not exists public.academic_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.academic_courses(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  sort_order integer not null default 0,
  coverage_percent integer not null default 0 check (coverage_percent between 0 and 100),
  understanding_percent integer not null default 0 check (understanding_percent between 0 and 100),
  status text not null default 'not_started' check (status in ('not_started','in_progress','covered','revised')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists academic_topics_course_idx on public.academic_topics(user_id,course_id,sort_order);
alter table public.academic_topics enable row level security;
drop policy if exists "Users manage own academic topics" on public.academic_topics;
create policy "Users manage own academic topics" on public.academic_topics
  for all to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (
    select 1 from public.academic_courses c where c.id = course_id and c.user_id = auth.uid()
  ));
grant select,insert,update,delete on public.academic_topics to authenticated;
drop trigger if exists set_academic_topics_updated_at on public.academic_topics;
create trigger set_academic_topics_updated_at before update on public.academic_topics
  for each row execute function public.set_productivity_updated_at();

create table if not exists public.academic_assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.academic_courses(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  assessment_type text not null default 'test' check (assessment_type in ('test','quiz','practical','assignment','presentation','exam','other')),
  assessment_date date not null,
  total_marks numeric(8,2) not null check (total_marks > 0),
  obtained_marks numeric(8,2) check (obtained_marks >= 0 and obtained_marks <= total_marks),
  weight_percent numeric(5,2) check (weight_percent between 0 and 100),
  status text not null default 'upcoming' check (status in ('upcoming','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists academic_assessments_course_date_idx on public.academic_assessments(user_id,course_id,assessment_date);
alter table public.academic_assessments enable row level security;
drop policy if exists "Users manage own academic assessments" on public.academic_assessments;
create policy "Users manage own academic assessments" on public.academic_assessments
  for all to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (
    select 1 from public.academic_courses c where c.id = course_id and c.user_id = auth.uid()
  ));
grant select,insert,update,delete on public.academic_assessments to authenticated;
drop trigger if exists set_academic_assessments_updated_at on public.academic_assessments;
create trigger set_academic_assessments_updated_at before update on public.academic_assessments
  for each row execute function public.set_productivity_updated_at();

create table if not exists public.academic_assessment_topics (
  user_id uuid not null references auth.users(id) on delete cascade,
  assessment_id uuid not null references public.academic_assessments(id) on delete cascade,
  topic_id uuid not null references public.academic_topics(id) on delete cascade,
  primary key (assessment_id, topic_id)
);
alter table public.academic_assessment_topics enable row level security;
drop policy if exists "Users manage own assessment topic links" on public.academic_assessment_topics;
create policy "Users manage own assessment topic links" on public.academic_assessment_topics
  for all to authenticated using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.academic_assessments a where a.id = assessment_id and a.user_id = auth.uid())
    and exists (select 1 from public.academic_topics t where t.id = topic_id and t.user_id = auth.uid())
  );
grant select,insert,update,delete on public.academic_assessment_topics to authenticated;
