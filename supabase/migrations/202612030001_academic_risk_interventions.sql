-- NexusOS: protected academic risk interventions
-- Existing tasks, daily plans, reminders and learning records are preserved.

create table if not exists public.academic_interventions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.academic_courses(id) on delete cascade,
  assessment_id uuid not null references public.academic_assessments(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  status text not null default 'active' check (status in ('active','reconciled','superseded')),
  reminder_interval_minutes integer not null default 120 check (reminder_interval_minutes between 15 and 1440),
  next_reminder_at timestamptz,
  started_at timestamptz not null default now(),
  reconciled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, assessment_id)
);

create index if not exists academic_interventions_user_status_idx
  on public.academic_interventions(user_id, status, next_reminder_at);

alter table public.academic_interventions enable row level security;
drop policy if exists "Users manage own academic interventions" on public.academic_interventions;
create policy "Users manage own academic interventions" on public.academic_interventions
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.academic_interventions to authenticated;

drop trigger if exists set_academic_interventions_updated_at on public.academic_interventions;
create trigger set_academic_interventions_updated_at
before update on public.academic_interventions
for each row execute function public.set_productivity_updated_at();

alter table public.tasks
  add column if not exists is_protected boolean not null default false,
  add column if not exists source_type text,
  add column if not exists source_id uuid;

alter table public.daily_plan_items
  add column if not exists is_protected boolean not null default false,
  add column if not exists intervention_id uuid references public.academic_interventions(id) on delete cascade;

-- Protected intervention tasks and plan entries cannot be deleted while active.
create or replace function public.guard_protected_academic_priority()
returns trigger language plpgsql security invoker set search_path = public as $fn$
begin
  if old.is_protected and exists (
    select 1 from public.academic_interventions i
    where i.id = old.intervention_id and i.status = 'active'
  ) then
    if tg_op = 'DELETE' or not new.is_protected then
      raise exception 'This academic priority is protected until its intervention is reconciled.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$fn$;

drop trigger if exists protect_academic_daily_plan_item on public.daily_plan_items;
create trigger protect_academic_daily_plan_item
before update or delete on public.daily_plan_items
for each row execute function public.guard_protected_academic_priority();

create or replace function public.guard_protected_academic_task()
returns trigger language plpgsql security invoker set search_path = public as $fn$
begin
  if old.is_protected and old.source_type = 'academic_intervention' and exists (
    select 1 from public.academic_interventions i
    where i.id = old.source_id and i.status = 'active'
  ) then
    if tg_op = 'DELETE' or not new.is_protected or new.status = 'cancelled' then
      raise exception 'This academic task is protected until its intervention is reconciled.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$fn$;

drop trigger if exists protect_academic_task on public.tasks;
create trigger protect_academic_task
before update or delete on public.tasks
for each row execute function public.guard_protected_academic_task();

create unique index if not exists daily_plan_items_intervention_unique
  on public.daily_plan_items(plan_id, intervention_id)
  where intervention_id is not null;

alter table public.reminders
  add column if not exists academic_intervention_id uuid references public.academic_interventions(id) on delete cascade;

create index if not exists reminders_intervention_idx
  on public.reminders(academic_intervention_id)
  where academic_intervention_id is not null;

-- Starts an intervention only when all three academic risk conditions are met:
-- assessment within 14 days, prior cumulative marks below 50%, and linked-topic
-- coverage and understanding both below 50%.
create or replace function public.start_academic_intervention(
  p_assessment_id uuid,
  p_plan_date date default current_date
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_course_id uuid;
  v_course_code text;
  v_course_title text;
  v_assessment_title text;
  v_assessment_date date;
  v_days integer;
  v_score numeric;
  v_coverage numeric;
  v_understanding numeric;
  v_topic_count integer;
  v_intervention_id uuid;
  v_task_id uuid;
  v_status text;
  v_plan_id uuid;
  v_task_title text;
begin
  if v_user_id is null then
    raise exception 'You must be signed in to start an academic intervention.';
  end if;

  select a.course_id, c.course_code, c.title, a.title, a.assessment_date,
         (a.assessment_date - current_date)
    into v_course_id, v_course_code, v_course_title, v_assessment_title, v_assessment_date, v_days
  from academic_assessments a
  join academic_courses c on c.id = a.course_id
  where a.id = p_assessment_id
    and a.user_id = v_user_id
    and c.user_id = v_user_id
    and a.status = 'upcoming';

  if not found or v_days < 0 or v_days > 14 then
    return null;
  end if;

  select case when coalesce(sum(total_marks), 0) > 0
    then sum(obtained_marks) / sum(total_marks) * 100 else null end
    into v_score
  from academic_assessments
  where course_id = v_course_id
    and user_id = v_user_id
    and status = 'completed'
    and obtained_marks is not null;

  if v_score is null or v_score >= 50 then
    return null;
  end if;

  select count(*), avg(t.coverage_percent), avg(t.understanding_percent)
    into v_topic_count, v_coverage, v_understanding
  from academic_topics t
  where t.course_id = v_course_id
    and t.user_id = v_user_id
    and (
      not exists (
        select 1 from academic_assessment_topics at
        where at.assessment_id = p_assessment_id and at.user_id = v_user_id
      )
      or t.id in (
        select at.topic_id from academic_assessment_topics at
        where at.assessment_id = p_assessment_id and at.user_id = v_user_id
      )
    );

  if v_topic_count = 0 or v_coverage is null or v_understanding is null
     or v_coverage >= 50 or v_understanding >= 50 then
    return null;
  end if;

  insert into academic_interventions (
    user_id, course_id, assessment_id, status, next_reminder_at
  ) values (
    v_user_id, v_course_id, p_assessment_id, 'active', now() + interval '4 hours'
  )
  on conflict (user_id, assessment_id) do nothing
  returning id, task_id into v_intervention_id, v_task_id;

  if v_intervention_id is null then
    select id, task_id, status
      into v_intervention_id, v_task_id, v_status
      from academic_interventions
      where user_id = v_user_id and assessment_id = p_assessment_id;
  else
    v_status := 'active';
  end if;

  -- A reconciled intervention stays reconciled even if the dashboard refreshes.
  if v_status <> 'active' then
    return v_intervention_id;
  end if;

  v_task_title := 'Reconcile: ' || v_course_code || ' assessment';

  if v_task_id is null or not exists (
    select 1 from tasks where id = v_task_id and user_id = v_user_id
  ) then
    insert into tasks (
      user_id, title, description, status, priority, due_at,
      estimated_minutes, next_action, is_protected, source_type, source_id
    ) values (
      v_user_id,
      v_task_title,
      'Academic intervention for ' || v_course_title || ': ' || v_assessment_title ||
      '. Previous assessment average ' || round(v_score, 1) ||
      '%, syllabus coverage ' || round(v_coverage, 1) ||
      '%, understanding ' || round(v_understanding, 1) ||
      '%. Work through the assessed topics, identify gaps, practise questions and review progress.',
      'todo', 'urgent', v_assessment_date::timestamptz,
      90,
      'Open the assessment syllabus topics and identify the first concept you cannot explain or apply.',
      true, 'academic_intervention', v_intervention_id
    ) returning id into v_task_id;

    update academic_interventions set task_id = v_task_id
    where id = v_intervention_id and user_id = v_user_id;
  else
    update tasks set is_protected = true, priority = 'urgent'
    where id = v_task_id and user_id = v_user_id;
  end if;

  insert into daily_plans (user_id, plan_date, available_minutes)
  values (v_user_id, p_plan_date, 240)
  on conflict (user_id, plan_date) do nothing;

  select id into v_plan_id from daily_plans
  where user_id = v_user_id and plan_date = p_plan_date;

  insert into daily_plan_items (
    plan_id, task_id, position, planned_minutes, is_protected, intervention_id
  ) values (
    v_plan_id, v_task_id, 0, 90, true, v_intervention_id
  )
  on conflict (plan_id, intervention_id) where intervention_id is not null
  do update set is_protected = true, planned_minutes = greatest(daily_plan_items.planned_minutes, 90);

  -- One initial reminder at +2h. The processor schedules subsequent reminders
  -- at the configured interval while the intervention remains active.
  if not exists (
    select 1 from reminders
    where academic_intervention_id = v_intervention_id and status = 'pending'
  ) then
    insert into reminders (
      user_id, task_id, title, description, remind_at, academic_intervention_id
    ) values (
      v_user_id, v_task_id,
      'Academic reconciliation check',
      v_course_code || ' · ' || v_assessment_title || '. Review your protected study priority and update your progress.',
      now() + interval '2 hours',
      v_intervention_id
    );
  end if;

  return v_intervention_id;
end;
$$;

grant execute on function public.start_academic_intervention(uuid, date) to authenticated;

-- Called by NexusOS while the app is open. It creates at most one due reminder
-- per active intervention per processing pass, then advances the next due time.
create or replace function public.process_academic_intervention_reminders()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_count integer := 0;
  v_row record;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to process academic reminders.';
  end if;

  for v_row in
    select i.id, i.user_id, i.task_id, i.reminder_interval_minutes,
           c.course_code, a.title as assessment_title
    from academic_interventions i
    join academic_courses c on c.id = i.course_id
    join academic_assessments a on a.id = i.assessment_id
    where i.user_id = auth.uid()
      and i.status = 'active'
      and i.next_reminder_at is not null
      and i.next_reminder_at <= now()
    for update of i
  loop
    insert into reminders (
      user_id, task_id, title, description, remind_at, academic_intervention_id
    ) values (
      v_row.user_id, v_row.task_id,
      'Academic reconciliation check',
      v_row.course_code || ' · ' || v_row.assessment_title || '. Review your protected study priority and update your progress.',
      now(),
      v_row.id
    );
    update academic_interventions
      set next_reminder_at = now() + make_interval(mins => v_row.reminder_interval_minutes)
      where id = v_row.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

grant execute on function public.process_academic_intervention_reminders() to authenticated;

create or replace function public.reconcile_academic_intervention(p_intervention_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_task_id uuid;
begin
  select task_id into v_task_id
  from academic_interventions
  where id = p_intervention_id and user_id = auth.uid() and status = 'active'
  for update;

  if not found then
    return false;
  end if;

  update academic_interventions
    set status = 'reconciled', reconciled_at = now(), next_reminder_at = null
    where id = p_intervention_id and user_id = auth.uid();

  update tasks set is_protected = false
    where id = v_task_id and user_id = auth.uid();

  update daily_plan_items set is_protected = false
    where intervention_id = p_intervention_id;

  update reminders set status = 'completed', resolved_at = now()
    where academic_intervention_id = p_intervention_id and status = 'pending';

  return true;
end;
$$;

grant execute on function public.reconcile_academic_intervention(uuid) to authenticated;
