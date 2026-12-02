-- Academic coursework register
create table if not exists public.academic_coursework (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.academic_courses(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  coursework_type text not null default 'assignment' check (coursework_type in ('assignment','practical_report','presentation','group_project','research_paper','fieldwork','other')),
  description text,
  due_date date,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'not_started' check (status in ('not_started','in_progress','submitted','completed','cancelled')),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  submitted_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists academic_coursework_user_due_idx on public.academic_coursework(user_id,due_date,status);
alter table public.academic_coursework enable row level security;
drop policy if exists "Users manage own academic coursework" on public.academic_coursework;
create policy "Users manage own academic coursework" on public.academic_coursework
  for all to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (
    select 1 from public.academic_courses c where c.id = course_id and c.user_id = auth.uid()
  ));
grant select,insert,update,delete on public.academic_coursework to authenticated;
drop trigger if exists set_academic_coursework_updated_at on public.academic_coursework;
create trigger set_academic_coursework_updated_at before update on public.academic_coursework
  for each row execute function public.set_productivity_updated_at();
