-- One active log per planned occurrence. Keep a hidden row after undo so a
-- replay of the original confirmation cannot bring an undone meal back.
alter table public.meals
  add column plan_entry_id uuid,
  add column removed_at timestamptz;
create unique index meals_active_plan_entry_idx on public.meals (user_id, plan_entry_id)
  where plan_entry_id is not null and removed_at is null;

drop policy "meals are self-scoped" on public.meals;
create policy "read active meals" on public.meals for select to authenticated
  using ((select auth.uid()) = user_id and removed_at is null);
create policy "insert own meals" on public.meals for insert to authenticated
  with check ((select auth.uid()) = user_id and plan_entry_id is null and removed_at is null);
create policy "update active meals" on public.meals for update to authenticated
  using ((select auth.uid()) = user_id and removed_at is null)
  with check ((select auth.uid()) = user_id and removed_at is null);
create policy "delete ad hoc meals" on public.meals for delete to authenticated
  using ((select auth.uid()) = user_id and plan_entry_id is null);

create function public.confirm_planned_meal(details jsonb)
returns setof public.meals
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  requested public.meals := jsonb_populate_record(null::public.meals, details);
  occurrence_id uuid;
begin
  if owner_id is null or requested.id is null or requested.plan_entry_id is null then
    raise exception 'A signed-in user and meal occurrence are required' using errcode = '22023';
  end if;

  -- Only this account's occurrence may be linked. A plan deleted elsewhere can
  -- still leave a historical meal after the queued confirmation arrives.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || ':' || requested.plan_entry_id::text, 0));
  select id into occurrence_id from public.meal_plan_entries
    where id = requested.plan_entry_id and user_id = owner_id;

  if occurrence_id is null then
    -- Keep the association if a replay follows deletion of the plan.
    select plan_entry_id into occurrence_id from public.meals
      where id = requested.id and user_id = owner_id;
  end if;

  insert into public.meals (
    id, user_id, plan_entry_id, removed_at, meal_date, consumed_at, timezone, meal_type,
    serving_quantity, serving_unit, name, calories, protein_g, carbs_g, fat_g, source,
    provider_id, confidence, notes, image_path, components
  ) values (
    requested.id, owner_id, occurrence_id,
    case when occurrence_id is not null and exists (
      select 1 from public.meals
        where user_id = owner_id and plan_entry_id = occurrence_id and id <> requested.id and removed_at is null
    ) then statement_timestamp() end,
    requested.meal_date, requested.consumed_at, requested.timezone, requested.meal_type,
    requested.serving_quantity, requested.serving_unit, requested.name, requested.calories,
    requested.protein_g, requested.carbs_g, requested.fat_g, requested.source,
    requested.provider_id, requested.confidence, requested.notes, requested.image_path,
    coalesce(requested.components, '[]'::jsonb)
  ) on conflict (id) do nothing;

  return query select m.* from public.meals m where m.user_id = owner_id and m.removed_at is null
    and (m.id = requested.id or (occurrence_id is not null and m.plan_entry_id = occurrence_id));
end;
$$;

create function public.remove_planned_meal(meal_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with removed as (
    update public.meals set removed_at = statement_timestamp()
      where id = meal_id and user_id = auth.uid() and removed_at is null
      returning id
  )
  select exists (select 1 from removed);
$$;

revoke all on function public.remove_planned_meal(uuid) from public, anon;
grant execute on function public.remove_planned_meal(uuid) to authenticated;
revoke all on function public.confirm_planned_meal(jsonb) from public, anon;
grant execute on function public.confirm_planned_meal(jsonb) to authenticated;
