import { planContainsDate } from '../dailyDecisionSystem';

import { mealWindowFor } from './dates';
import type { MealLogRecord, MealPlan, MealType, Recipe } from './types';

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

export function nextPlannedMeal(
  plans: readonly MealPlan[], mealsToday: readonly MealLogRecord[], date: string, now: Date,
) {
  const hours = now.getHours();
  if (hours >= 22) return undefined;
  const order: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
  const window = hours < 5 ? 'breakfast' : mealWindowFor(now);
  const entries = currentMealPlan(plans, date)?.entries ?? [];
  return order.slice(order.indexOf(window))
    .filter((type) => !mealsToday.some((meal) => meal.mealType === type))
    .map((type) => entries.find((entry) => entry.localDate === date && entry.mealType === type))
    .find(Boolean);
}
