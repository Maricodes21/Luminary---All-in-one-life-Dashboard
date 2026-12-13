import type { Habit, HabitSchedule } from '@/stores/useProductionStore';

export const DEFAULT_HABIT_SCHEDULE: HabitSchedule = {
  days: [0, 1, 2, 3, 4, 5, 6],
  timeWindow: 'anytime',
  weeklyTarget: 5,
};

export const HABIT_TIME_WINDOWS = [
  { value: 'morning', label: 'Morning' },
  { value: 'day', label: 'Daytime' },
  { value: 'evening', label: 'Evening' },
] as const;

export function isHabitActiveOn(habit: Habit, date: string): boolean {
  if (habit.archivedAt && date >= habit.archivedAt.slice(0, 10)) return false;
  if (habit.activeFrom && date < habit.activeFrom) return false;
  if (habit.activeUntil && date > habit.activeUntil) return false;
  return true;
}

export function isHabitScheduledOn(habit: Habit, date: string): boolean {
  return isHabitDueOn(habit, date) && !isHabitSkippedOn(habit, date);
}

export function isHabitSkippedOn(habit: Habit, date: string): boolean {
  return Boolean(habit.skippedOn?.includes(date) || habit.pausedOn?.includes(date));
}

export function isHabitDoneOn(habit: Habit, date: string): boolean {
  return habit.completedOn.includes(date) && !isHabitSkippedOn(habit, date);
}

export function habitAndReplacements(habits: readonly Habit[], rootId: string): Habit[] {
  const family = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const habit of habits) {
      if (habit.replacesId && family.has(habit.replacesId) && !family.has(habit.id)) {
        family.add(habit.id);
        grew = true;
      }
    }
  }
  return habits.filter((habit) => family.has(habit.id));
}

export function isHabitDueOn(habit: Habit, date: string): boolean {
  if (!isHabitActiveOn(habit, date)) return false;
  const schedule = habit.schedule ?? DEFAULT_HABIT_SCHEDULE;
  return schedule.days.includes(weekdayForLocalDate(date));
}

export function activeHabitsForDate(habits: Habit[], date: string): Habit[] {
  return sortHabits(habits.filter((habit) => isHabitScheduledOn(habit, date)));
}

export function scheduledHabitsForDate(habits: Habit[], date: string): Habit[] {
  return sortHabits(habits.filter((habit) => isHabitDueOn(habit, date)));
}

export function habitDayLog(habits: Habit[], date: string, { includeInactiveRecords = false } = {}) {
  const entries = sortHabits(habits).flatMap((habit) => {
    if (!includeInactiveRecords && !isHabitActiveOn(habit, date)) return [];
    const skipped = isHabitSkippedOn(habit, date);
    const done = isHabitDoneOn(habit, date);
    // Historical records still belong to this day after a schedule changes.
    if (!done && !skipped && !isHabitDueOn(habit, date)) return [];
    return [{ habit, done, skipped }];
  });
  return {
    entries,
    completed: entries.filter(({ done }) => done).length,
    total: entries.filter(({ skipped }) => !skipped).length,
  };
}

export function habitWeekDates(date: string): Date[] {
  const anchor = localDateFromKey(date);
  const daysSinceMonday = (anchor.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => shiftDate(anchor, index - daysSinceMonday));
}

export function shiftLocalDate(date: string, days: number): string {
  return localDateKey(shiftDate(localDateFromKey(date), days));
}

export function previousLocalDate(date: string): string {
  return shiftLocalDate(date, -1);
}

export function nextLocalDate(date: string): string {
  return shiftLocalDate(date, 1);
}

export function localDateKey(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function weekdayForLocalDate(date: string): number {
  return localDateFromKey(date).getDay();
}

export function localDateFromKey(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, Math.max(0, month - 1), day, 12);
}

function shiftDate(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

function timeWindowOrder(window: HabitSchedule['timeWindow'] | undefined): number {
  if (window === 'morning') return 0;
  if (window === 'day') return 1;
  if (window === 'evening') return 2;
  return 3;
}

function sortHabits(habits: Habit[]): Habit[] {
  return [...habits].sort((left, right) => {
    const windowDifference = timeWindowOrder(left.schedule?.timeWindow) - timeWindowOrder(right.schedule?.timeWindow);
    return windowDifference || left.position - right.position;
  });
}
