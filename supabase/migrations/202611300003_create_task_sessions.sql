-- Guided focus sessions for NexusOS
create table if not exists public.task_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  status text not null default 'active' check (status in ('active','paused','completed')),
  started_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  current_step text,
  reflection text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists task_sessions_user_status_idx
  on public.task_sessions(user_id, status, updated_at desc);
create index if not exists task_sessions_task_idx
  on public.task_sessions(task_id, created_at desc);

alter table public.task_sessions enable row level security;
drop policy if exists "Users can view their own task sessions" on public.task_sessions;
create policy "Users can view their own task sessions" on public.task_sessions
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can create their own task sessions" on public.task_sessions;
create policy "Users can create their own task sessions" on public.task_sessions
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can update their own task sessions" on public.task_sessions;
create policy "Users can update their own task sessions" on public.task_sessions
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own task sessions" on public.task_sessions;
create policy "Users can delete their own task sessions" on public.task_sessions
  for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.task_sessions to authenticated;

drop trigger if exists set_task_sessions_updated_at on public.task_sessions;
create trigger set_task_sessions_updated_at
before update on public.task_sessions
for each row execute function public.set_productivity_updated_at();
