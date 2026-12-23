create table public.tracker_preferences (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  section text not null check (section in ('work', 'meals', 'workouts')),
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  revision timestamptz not null,
  primary key (user_id, section)
);

alter table public.tracker_preferences enable row level security;
create policy "own tracker preferences" on public.tracker_preferences to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.tracker_preferences to authenticated;

create function public.save_tracker_preference(pref_section text, pref_settings jsonb, pref_revision timestamptz)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.tracker_preferences (user_id, section, settings, revision)
  values (auth.uid(), pref_section, pref_settings, pref_revision)
  on conflict (user_id, section) do update
  set settings = excluded.settings, revision = excluded.revision
  where public.tracker_preferences.revision < excluded.revision;
$$;

revoke all on function public.save_tracker_preference(text, jsonb, timestamptz) from public, anon;
grant execute on function public.save_tracker_preference(text, jsonb, timestamptz) to authenticated;
