import { localDateKey } from './meals/dates';
import { shiftDay, weekStart } from './growth';
import { isHabitDoneOn, isHabitDueOn } from './habits';
import type { Habit } from '@/stores/useProductionStore';

export type GrowthPeriod = 'week' | 'month' | 'quarter';
export type DatedRange = { from: string; until: string };

export function growthRange(today: string, period: GrowthPeriod, back: number): DatedRange {
  const anchor = new Date(today + 'T12:00:00');
  const months = period === 'quarter' ? 3 : 1;
  const from = period === 'week' ? shiftDay(weekStart(anchor), -7 * back)
    : new Date(anchor.getFullYear(), anchor.getMonth() - back * months - (period === 'quarter' ? 2 : 0), 1, 12);
  const until = period === 'week' ? shiftDay(from, 7) : new Date(from.getFullYear(), from.getMonth() + months, 1, 12);
  return { from: localDateKey(from), until: localDateKey(until) };
}

export function daysInRange(range: DatedRange, today: string) {
  const days: string[] = [];
  for (let date = range.from; date < range.until && date <= today; date = localDateKey(shiftDay(new Date(date + 'T12:00:00'), 1))) {
    days.push(date);
  }
  return days;
}

export function growthTotals(days: readonly string[], records: {
  habits: readonly Habit[];
  meals: readonly { localDate: string }[];
  workouts: readonly { id: string; date: string }[];
  contributions: readonly { id: string; date: string; amountCents: number }[];
}) {
  const span = new Set(days);
  const due = days.flatMap((day) => records.habits.filter((habit) => isHabitDueOn(habit, day)).map((habit) => ({ habit, day })));
  const workouts = new Set(records.workouts.filter((entry) => span.has(entry.date)).map((entry) => entry.id));
  const mealDays = new Set(records.meals.filter((meal) => span.has(meal.localDate)).map((meal) => meal.localDate));
  const savings = new Map(records.contributions.filter((item) => span.has(item.date)).map((item) => [item.id, item.amountCents]));
  return {
    dueHabits: due.length,
    completedHabits: due.filter(({ habit, day }) => isHabitDoneOn(habit, day)).length,
    workouts: workouts.size,
    mealDays: mealDays.size,
    savingsCents: [...savings.values()].reduce((a, b) => a + b, 0),
  };
}
