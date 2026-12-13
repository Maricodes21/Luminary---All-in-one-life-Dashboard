import { planContainsDate } from '../dailyDecisionSystem';

import type { MealPlan, Recipe } from './types';

/** A saved plan stays visible even when its recipe totals miss a daily target. */
export function currentMealPlan(plans: readonly MealPlan[], localDate: string): MealPlan | null {
  return (
    plans.find((plan) => plan.entries.length > 0 && planContainsDate(plan.weekOf, localDate)) ??
    null
  );
}

export function recipeTotalMinutes(recipe?: Recipe | null) {
  if (!recipe) return null;
  const prep = recipe.prepMinutes ?? 0;
  const cook = recipe.cookMinutes ?? recipe.steps?.reduce((total, step) => total + (step.durationMinutes ?? 0), 0) ?? 0;
  return prep + cook > 0 ? prep + cook : null;
}
