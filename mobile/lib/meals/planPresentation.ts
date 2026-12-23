import { localDateKey, mealWindowFor } from './dates';
import type { MealLogRecord, MealPlan, MealPlanEntry, MealType, Recipe } from './types';

/** A saved plan stays visible even when its recipe totals miss a daily target. */
export function currentMealPlan(plans: readonly MealPlan[], localDate: string): MealPlan | null {
  return (
    plans.find((plan) => plan.entries.length > 0 && mealPlanDates(plan).includes(localDate)) ??
    null
  );
}

export function mealPlanDates(plan: MealPlan) {
  return Array.from({ length: plan.periodDays ?? 7 }, (_, index) => {
    const date = new Date(plan.weekOf + 'T12:00:00');
    date.setDate(date.getDate() + index);
    return localDateKey(date);
  });
}

export function recipeTotalMinutes(recipe?: Recipe | null) {
  if (!recipe) return null;
  const prep = recipe.prepMinutes ?? 0;
  const cook = recipe.cookMinutes ?? recipe.steps?.reduce((total, step) => total + (step.durationMinutes ?? 0), 0) ?? 0;
  return prep + cook > 0 ? prep + cook : null;
}

export function loggedMealForEntry(entry: MealPlanEntry, meals: readonly MealLogRecord[]) {
  return meals.find((meal) => meal.planEntryId === entry.id);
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
    .map((type) => entries.find((entry) =>
      entry.localDate === date && entry.mealType === type && !loggedMealForEntry(entry, mealsToday),
    ))
    .find(Boolean);
}
