-- NexusOS Phase 2: Universal Inbox
-- Run this entire script in Supabase SQL Editor.

create table if not exists public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  content text,
  item_type text not null default 'other'
    check (item_type in ('task', 'idea', 'note', 'commitment', 'follow_up', 'question', 'other')),
  status text not null default 'inbox'
    check (status in ('inbox', 'processed', 'archived')),
  source text not null default 'quick_capture',
  due_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists inbox_items_user_status_created_idx
  on public.inbox_items (user_id, status, created_at desc);

alter table public.inbox_items enable row level security;

drop policy if exists "Users can view their own inbox items" on public.inbox_items;
create policy "Users can view their own inbox items"
  on public.inbox_items for select
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own inbox items" on public.inbox_items;
create policy "Users can create their own inbox items"
  on public.inbox_items for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own inbox items" on public.inbox_items;
create policy "Users can update their own inbox items"
  on public.inbox_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own inbox items" on public.inbox_items;
create policy "Users can delete their own inbox items"
  on public.inbox_items for delete
  using (auth.uid() = user_id);

create or replace function public.set_inbox_item_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_inbox_item_updated_at on public.inbox_items;
create trigger set_inbox_item_updated_at
before update on public.inbox_items
for each row execute function public.set_inbox_item_updated_at();

grant select, insert, update, delete on public.inbox_items to authenticated;
