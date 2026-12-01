-- NexusOS Phase 7: Learning Hub
create table if not exists public.learning_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  subject text,
  source text,
  stage text not null default 'captured'
    check (stage in ('captured','understood','recalled','applied','reviewed')),
  understanding_notes text,
  recall_notes text,
  application_notes text,
  review_notes text,
  next_review_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists learning_entries_user_stage_idx
  on public.learning_entries(user_id, stage, updated_at desc);
create index if not exists learning_entries_task_idx
  on public.learning_entries(task_id);

alter table public.learning_entries enable row level security;

drop policy if exists "Users can view their own learning entries" on public.learning_entries;
create policy "Users can view their own learning entries"
  on public.learning_entries for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own learning entries" on public.learning_entries;
create policy "Users can create their own learning entries"
  on public.learning_entries for insert to authenticated
  with check (
    auth.uid() = user_id
    and (task_id is null or exists (
      select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid()
    ))
  );

drop policy if exists "Users can update their own learning entries" on public.learning_entries;
create policy "Users can update their own learning entries"
  on public.learning_entries for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (task_id is null or exists (
      select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid()
    ))
  );

drop policy if exists "Users can delete their own learning entries" on public.learning_entries;
create policy "Users can delete their own learning entries"
  on public.learning_entries for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.learning_entries to authenticated;

drop trigger if exists set_learning_entries_updated_at on public.learning_entries;
create trigger set_learning_entries_updated_at
before update on public.learning_entries
for each row execute function public.set_productivity_updated_at();
