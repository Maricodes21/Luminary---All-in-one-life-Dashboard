import { localDateKey } from './meals/dates';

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

export function goalWeek(goals: Goal[], week: Date, today: string, records: GoalDays) {
  const days = Array.from({ length: 7 }, (_, index) => localDateKey(shiftDay(week, index)));
  const through = days.filter((day) => day <= today).at(-1);
  if (!through) return [];
  return goals.flatMap((goal) => {
    const plan = goalPlanOn(goal, through);
    if (!plan || plan.paused) return [];
    const available = days.filter((day) => day >= plan.from);
    const completed = available.filter((day) => day <= today && (
      plan.source === 'manual' ? goal.checked.includes(day) : records[plan.source].has(day)
    ));
    return [{
      goal,
      plan,
      completed,
      target: Math.min(plan.target, available.length),
      partial: available.length < days.length,
    }];
  });
}
