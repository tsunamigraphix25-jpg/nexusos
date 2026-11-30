-- NexusOS Phase 6: Persistent reminders
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  description text,
  remind_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'dismissed')),
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reminders_user_time_idx
  on public.reminders(user_id, remind_at asc)
  where status = 'pending';

create index if not exists reminders_task_idx
  on public.reminders(task_id);

alter table public.reminders enable row level security;

drop policy if exists "Users can view their own reminders" on public.reminders;
create policy "Users can view their own reminders"
  on public.reminders for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own reminders" on public.reminders;
create policy "Users can create their own reminders"
  on public.reminders for insert to authenticated
  with check (
    auth.uid() = user_id
    and (
      task_id is null
      or exists (
        select 1 from public.tasks t
        where t.id = task_id and t.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can update their own reminders" on public.reminders;
create policy "Users can update their own reminders"
  on public.reminders for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      task_id is null
      or exists (
        select 1 from public.tasks t
        where t.id = task_id and t.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can delete their own reminders" on public.reminders;
create policy "Users can delete their own reminders"
  on public.reminders for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete
  on public.reminders to authenticated;

drop trigger if exists set_reminders_updated_at on public.reminders;
create trigger set_reminders_updated_at
before update on public.reminders
for each row execute function public.set_productivity_updated_at();
