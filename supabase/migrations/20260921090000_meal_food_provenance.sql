-- Multi-source meal provenance for USDA, UK CoFID, cited web records, and scanned meal parts.

alter table public.meals
  drop constraint if exists meals_source_check;

alter table public.meals
  add constraint meals_source_check check (
    source in (
      'manual',
      'curated',
      'usda',
      'cofid',
      'open_food_facts',
      'community',
      'commercial',
      'ai_vision',
      'grounded_web'
    )
  ),
  add column if not exists components jsonb not null default '[]'::jsonb;

alter table public.meals
  drop constraint if exists meals_components_are_array;

alter table public.meals
  add constraint meals_components_are_array check (jsonb_typeof(components) = 'array');

alter table public.recipes
  add column if not exists source_platform text,
  add column if not exists source_creator text,
  add column if not exists source_published_at timestamptz,
  add column if not exists source_reviewed_at timestamptz,
  add column if not exists source_revision text,
  add column if not exists nutrition_provenance jsonb not null default '{}'::jsonb,
  add column if not exists preparation_method text,
  add column if not exists goal_tags text[] not null default '{}';

alter table public.recipes
  drop constraint if exists recipes_source_platform_check;

alter table public.recipes
  add constraint recipes_source_platform_check check (
    source_platform is null
    or source_platform in ('tiktok', 'instagram', 'pinterest', 'youtube', 'web', 'original')
  );

comment on column public.meals.components is
  'Immutable meal-part snapshots: quantity, unit, nutrition, provider id, source URL, and source version.';
comment on column public.recipes.nutrition_provenance is
  'Reviewed ingredient-level nutrition sources and calculation notes; social claims are not accepted as verification.';
