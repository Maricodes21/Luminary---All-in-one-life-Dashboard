-- Plans can be saved without nutrition targets or with only selected nutrients.
-- Keep existing target snapshots and owner policies.
alter table public.meal_plans
  alter column calorie_target drop not null,
  alter column protein_target_g drop not null,
  alter column carbs_target_g drop not null,
  alter column fat_target_g drop not null;
