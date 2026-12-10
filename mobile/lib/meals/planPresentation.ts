import { planContainsDate } from '../dailyDecisionSystem';

import type { MealPlan } from './types';

/** A saved plan stays visible even when its recipe totals miss a daily target. */
export function currentMealPlan(plans: readonly MealPlan[], localDate: string): MealPlan | null {
  return (
    plans.find((plan) => plan.entries.length > 0 && planContainsDate(plan.weekOf, localDate)) ??
    null
  );
}
