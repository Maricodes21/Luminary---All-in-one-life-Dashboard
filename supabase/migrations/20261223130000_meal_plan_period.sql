alter table public.meal_plans
  add column period_days integer not null default 7 check (period_days between 1 and 31);
