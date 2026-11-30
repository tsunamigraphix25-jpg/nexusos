-- NexusOS Phase 3: Projects and Tasks
create table if not exists public.projects (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(trim(name)) > 0),
 description text,
 status text not null default 'active' check (status in ('active','next','backlog','on_hold')),
 start_date date, due_date date, color text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists projects_user_status_idx on public.projects(user_id,status,created_at desc);
alter table public.projects enable row level security;
drop policy if exists "Users can view their own projects" on public.projects;
create policy "Users can view their own projects" on public.projects for select using (auth.uid() = user_id);
drop policy if exists "Users can create their own projects" on public.projects;
create policy "Users can create their own projects" on public.projects for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own projects" on public.projects;
create policy "Users can update their own projects" on public.projects for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own projects" on public.projects;
create policy "Users can delete their own projects" on public.projects for delete using (auth.uid() = user_id);
grant select,insert,update,delete on public.projects to authenticated;

create table if not exists public.tasks (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 project_id uuid references public.projects(id) on delete set null,
 title text not null check (char_length(trim(title)) > 0),
 description text,
 status text not null default 'todo' check (status in ('todo','in_progress','done','cancelled')),
 priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
 due_at timestamptz, scheduled_at timestamptz,
 estimated_minutes integer check (estimated_minutes is null or estimated_minutes > 0),
 next_action text, notes text, completed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists tasks_user_status_due_idx on public.tasks(user_id,status,due_at);
create index if not exists tasks_project_idx on public.tasks(project_id);
alter table public.tasks enable row level security;
drop policy if exists "Users can view their own tasks" on public.tasks;
create policy "Users can view their own tasks" on public.tasks for select using (auth.uid() = user_id);
drop policy if exists "Users can create their own tasks" on public.tasks;
create policy "Users can create their own tasks" on public.tasks for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own tasks" on public.tasks;
create policy "Users can update their own tasks" on public.tasks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own tasks" on public.tasks;
create policy "Users can delete their own tasks" on public.tasks for delete using (auth.uid() = user_id);
grant select,insert,update,delete on public.tasks to authenticated;

create or replace function public.set_productivity_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists set_projects_updated_at on public.projects;
create trigger set_projects_updated_at before update on public.projects for each row execute function public.set_productivity_updated_at();
drop trigger if exists set_tasks_updated_at on public.tasks;
create trigger set_tasks_updated_at before update on public.tasks for each row execute function public.set_productivity_updated_at();
-- Tasks are allowed to be independent. Deleting a project leaves its tasks intact.
