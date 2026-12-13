import { localDateKey } from './meals/dates';
import { DEFAULT_HABIT_SCHEDULE, habitAndReplacements, isHabitActiveOn, isHabitDoneOn, isHabitDueOn } from './habits';
import type { Habit } from '@/stores/useProductionStore';

export const goalSources = {
  manual: { label: 'Check it off myself', record: 'Checked off', action: '', route: null },
  meals: { label: 'Meal log', record: 'Meal logged', action: 'Log a meal', route: '/(tabs)/meals' },
  health: { label: 'Workout history', record: 'Workout recorded', action: 'Open Health', route: '/(tabs)/health' },
  journal: { label: 'Journal', record: 'Note saved', action: 'Write a note', route: '/(tabs)/journal' },
  money: { label: 'Expense log', record: 'Expense logged', action: 'Open Money', route: '/(tabs)/money' },
} as const;

export type GoalSource = keyof typeof goalSources;
export type GoalPlan = {
  title: string;
  action: string;
  target: number;
  source: GoalSource;
  from: string;
  paused?: boolean;
  habitId?: string;
};
export type Goal = { id: string; plans: GoalPlan[]; checked: string[] };
export type GoalDays = Record<Exclude<GoalSource, 'manual'>, ReadonlySet<string>>;

export function shiftDay(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

export function weekStart(date: Date) {
  return shiftDay(date, -((date.getDay() + 6) % 7));
}

export function goalPlanOn(goal: Goal, day: string) {
  return [...goal.plans].reverse().find((plan) => plan.from <= day);
}

export function goalChangeDate(goal: Goal, today: string, plan: Pick<GoalPlan, 'action' | 'paused'>, linkingHabit: boolean) {
  const active = goalPlanOn(goal, today);
  if (active && !active.paused && !plan.paused && plan.action &&
      (!active.action || (active.source === 'manual' && !active.habitId && linkingHabit))) {
    // Keep today's manual check-off visible if the habit becomes the new record.
    return active.action && goal.checked.includes(today)
      ? localDateKey(shiftDay(new Date(`${today}T12:00:00`), 1))
      : today;
  }
  return localDateKey(shiftDay(weekStart(new Date(`${today}T12:00:00`)), 7));
}

export function goalWeek(goals: Goal[], week: Date, today: string, records: GoalDays, habits: readonly Habit[] = []) {
  const days = Array.from({ length: 7 }, (_, index) => localDateKey(shiftDay(week, index)));
  const through = days.filter((day) => day <= today).at(-1);
  if (!through) return [];
  return goals.flatMap((goal) => {
    const plan = goalPlanOn(goal, through);
    if (!plan || plan.paused) return [];
    const habitFamily = plan.habitId ? habitAndReplacements(habits, plan.habitId) : [];
    const habit = habitFamily.find((item) => isHabitActiveOn(item, through)) ?? habitFamily.at(-1);
    const availability = days.filter((day) => {
      const dayPlan = day >= plan.from ? plan : goalPlanOn(goal, day);
      if (!dayPlan || dayPlan.paused || !dayPlan.action) return false;
      if (!dayPlan.habitId) return true;
      const family = dayPlan.habitId === plan.habitId ? habitFamily : habitAndReplacements(habits, dayPlan.habitId);
      return family.some((item) => isHabitDueOn(item, day) || isHabitDoneOn(item, day));
    });
    const completed = days.filter((day) => {
      if (day > today) return false;
      const dayPlan = goalPlanOn(goal, day);
      if (!dayPlan || dayPlan.paused || (!dayPlan.action && !dayPlan.habitId)) return false;
      if (dayPlan.habitId) {
        const family = dayPlan.habitId === plan.habitId ? habitFamily : habitAndReplacements(habits, dayPlan.habitId);
        return family.some((item) => isHabitDoneOn(item, day));
      }
      return dayPlan.source === 'manual' ? goal.checked.includes(day) : records[dayPlan.source].has(day);
    });
    return [{
      goal,
      plan,
      completed,
      habit,
      habitFamily,
      target: Math.min(habit ? (habit.schedule ?? DEFAULT_HABIT_SCHEDULE).weeklyTarget : plan.target, availability.length),
      partial: plan.from > days[0] && !goalPlanOn(goal, days[0])?.action,
    }];
  });
}

export function weeklyHabits(habits: readonly Habit[], week: Date, today: string, linkedIds: ReadonlySet<string>) {
  const days = Array.from({ length: 7 }, (_, index) => localDateKey(shiftDay(week, index)));
  return habits.flatMap((habit) => {
    if (linkedIds.has(habit.id)) return [];
    const scheduled = days.filter((day) => isHabitDueOn(habit, day) || isHabitDoneOn(habit, day));
    if (!scheduled.length || !scheduled.some((day) => day <= today)) return [];
    return [{
      habit,
      completed: scheduled.filter((day) => day <= today && isHabitDoneOn(habit, day)).length,
      target: Math.min(habit.schedule?.weeklyTarget ?? DEFAULT_HABIT_SCHEDULE.weeklyTarget, scheduled.length),
    }];
  });
}
