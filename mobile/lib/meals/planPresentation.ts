import { localDateKey, mealWindowFor } from './dates';
import type { MealTimes } from '../trackerPreferences';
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

export const defaultMealTimes = { breakfast: '07:30', lunch: '12:30', snack: '15:30', dinner: '18:30' } as const;

export function plannedTime(type: MealType, times?: MealTimes) {
  return times?.[type] ?? defaultMealTimes[type];
}

export function mealsForDate(plan: MealPlan | null, date: string, times?: MealTimes) {
  return (plan?.entries ?? []).filter((entry) => entry.localDate === date)
    .sort((a, b) => plannedTime(a.mealType, times).localeCompare(plannedTime(b.mealType, times)));
}

export function nextPlannedMeal(
  plans: readonly MealPlan[], mealsToday: readonly MealLogRecord[], date: string, now: Date, times?: MealTimes,
) {
  const hours = now.getHours();
  if (times && Object.values(times).some(Boolean)) {
    const entries = mealsForDate(currentMealPlan(plans, date), date, times);
    // Keep the current meal available for an hour, then surface the next one.
    const minutes = hours * 60 + now.getMinutes();
    const start = Math.max(0, minutes - 60);
    const earliest = String(Math.floor(start / 60)).padStart(2, '0') + ':' + String(start % 60).padStart(2, '0');
    return entries.find((entry) => plannedTime(entry.mealType, times) >= earliest && !loggedMealForEntry(entry, mealsToday));
  }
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
