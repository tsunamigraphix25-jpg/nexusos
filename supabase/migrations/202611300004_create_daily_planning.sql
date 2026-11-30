-- NexusOS Phase 5: Daily planning
create table if not exists public.daily_plans (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 plan_date date not null,
 available_minutes integer not null default 240 check (available_minutes > 0 and available_minutes <= 1440),
 notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,plan_date)
);
create index if not exists daily_plans_user_date_idx on public.daily_plans(user_id,plan_date desc);
alter table public.daily_plans enable row level security;
drop policy if exists "Users can view their own daily plans" on public.daily_plans;
create policy "Users can view their own daily plans" on public.daily_plans for select to authenticated using (auth.uid()=user_id);
drop policy if exists "Users can create their own daily plans" on public.daily_plans;
create policy "Users can create their own daily plans" on public.daily_plans for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "Users can update their own daily plans" on public.daily_plans;
create policy "Users can update their own daily plans" on public.daily_plans for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
drop policy if exists "Users can delete their own daily plans" on public.daily_plans;
create policy "Users can delete their own daily plans" on public.daily_plans for delete to authenticated using (auth.uid()=user_id);
grant select,insert,update,delete on public.daily_plans to authenticated;
drop trigger if exists set_daily_plans_updated_at on public.daily_plans;
create trigger set_daily_plans_updated_at before update on public.daily_plans for each row execute function public.set_productivity_updated_at();

create table if not exists public.daily_plan_items (
 id uuid primary key default gen_random_uuid(),
 plan_id uuid not null references public.daily_plans(id) on delete cascade,
 task_id uuid not null references public.tasks(id) on delete cascade,
 position integer not null default 0,
 planned_minutes integer not null default 30 check (planned_minutes > 0 and planned_minutes <= 1440),
 created_at timestamptz not null default now(),
 unique(plan_id,task_id)
);
create index if not exists daily_plan_items_plan_position_idx on public.daily_plan_items(plan_id,position);
alter table public.daily_plan_items enable row level security;
drop policy if exists "Users can view their own daily plan items" on public.daily_plan_items;
create policy "Users can view their own daily plan items" on public.daily_plan_items for select to authenticated using (exists(select 1 from public.daily_plans p where p.id=plan_id and p.user_id=auth.uid()));
drop policy if exists "Users can create their own daily plan items" on public.daily_plan_items;
create policy "Users can create their own daily plan items" on public.daily_plan_items for insert to authenticated with check (exists(select 1 from public.daily_plans p where p.id=plan_id and p.user_id=auth.uid()) and exists(select 1 from public.tasks t where t.id=task_id and t.user_id=auth.uid()));
drop policy if exists "Users can update their own daily plan items" on public.daily_plan_items;
create policy "Users can update their own daily plan items" on public.daily_plan_items for update to authenticated using (exists(select 1 from public.daily_plans p where p.id=plan_id and p.user_id=auth.uid())) with check (exists(select 1 from public.daily_plans p where p.id=plan_id and p.user_id=auth.uid()) and exists(select 1 from public.tasks t where t.id=task_id and t.user_id=auth.uid()));
drop policy if exists "Users can delete their own daily plan items" on public.daily_plan_items;
create policy "Users can delete their own daily plan items" on public.daily_plan_items for delete to authenticated using (exists(select 1 from public.daily_plans p where p.id=plan_id and p.user_id=auth.uid()));
grant select,insert,update,delete on public.daily_plan_items to authenticated;
