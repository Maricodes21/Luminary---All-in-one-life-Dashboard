import { workoutForDate } from './workoutPlanEditing';
import type { Habit, DailyTask, WorkoutPlan, LocalWorkoutLog, DailyWorkoutAdjustment } from '../stores/useProductionStore';
import type { MealLogRecord, MealPlan } from './meals/types';
import { currentMealPlan, loggedMealForEntry, plannedTime } from './meals/planPresentation';
import { billKey, type BillPayment, type MonthlyBill } from './budgetLedger';
import { assignedWindow, windowAt, windowGroups } from './dayWindows';
import { habitDayLog, shiftLocalDate } from './habits';
import { workHoursOn, type WorkSchedule, type MealTimes } from './trackerPreferences';

export const workoutTime = '17:30';

export type AgendaRow = {
  kind: 'habit' | 'task' | 'workout' | 'meal' | 'bill' | 'goal';
  id: string; title: string; done: boolean; skipped?: boolean; detail?: string;
  time?: string; window?: string; recipeId?: string; imageUri?: string;
};

interface AgendaData {
  today: string; schedule?: WorkSchedule; mealTimes?: MealTimes; habits: Habit[]; tasks: DailyTask[];
  plans: MealPlan[]; meals: MealLogRecord[]; workouts: WorkoutPlan[]; logs: LocalWorkoutLog[];
  adjustments?: Record<string, DailyWorkoutAdjustment>;
  bills: MonthlyBill[]; payments: BillPayment[]; goals?: AgendaRow[];
}

export function dayAgenda(date: string, data: AgendaData) {
  const day = new Date(date + 'T12:00:00');
  const groups = windowGroups(data.schedule, date);
  const previous = workHoursOn(data.schedule, shiftLocalDate(date, -1));
  if (previous && previous.end < previous.start && previous.end !== '00:00') {
    groups.unshift({ id: 'carry', name: 'Previous shift', start: '00:00', end: previous.end, icon: 'briefcase' });
  }
  const rows: AgendaRow[] = [];
  for (const { habit, done, skipped } of habitDayLog(data.habits, date, { includeInactiveRecords: date < data.today }).entries) {
    rows.push({ kind: 'habit', id: habit.id, title: habit.name, done, skipped, detail: skipped ? 'Skipped' : undefined,
      window: assignedWindow(groups, habit.schedule?.timeWindow) });
  }
  for (const task of data.tasks.filter((item) => item.dueDate === date)) {
    rows.push({ kind: 'task', id: task.id, title: task.title, done: !!task.completedOn, time: task.reminderTime ?? undefined });
  }
  if (date === data.today) rows.push(...(data.goals ?? []));
  const shown = new Set<string>();
  for (const entry of currentMealPlan(data.plans, date)?.entries ?? []) {
    if (entry.localDate !== date) continue;
    const logged = loggedMealForEntry(entry, data.meals);
    if (logged) shown.add(logged.id);
    rows.push({ kind: 'meal', id: entry.id, title: logged?.name ?? entry.name, done: !!logged,
      detail: logged ? 'Logged · ' + Math.round(logged.nutrition.calories) + ' kcal' : entry.mealType[0].toUpperCase() + entry.mealType.slice(1),
      recipeId: entry.recipeId, imageUri: entry.imageUri ?? entry.recipeSnapshot?.imageUri, time: plannedTime(entry.mealType, data.mealTimes) });
  }
  for (const meal of data.meals.filter((item) => item.localDate === date && !shown.has(item.id))) {
    rows.push({ kind: 'meal', id: meal.id, title: meal.name, done: true,
      time: new Date(meal.consumedAt).toTimeString().slice(0, 5), detail: 'Logged · ' + Math.round(meal.nutrition.calories) + ' kcal' });
  }
  const plan = data.workouts.find((item) => item.weekOf <= date);
  const session = workoutForDate(plan?.sessions?.[plan.scheduledWeekdays?.indexOf(day.getDay()) ?? -1], plan?.dayEdits?.[date]);
  const logs = data.logs.filter((item) => item.workoutDate === date);
  if (plan && session && !logs.some((log) => log.plannedSessionId === session.id || (!log.plannedSessionId && log.title === session.title))) {
    const adjustment = data.adjustments?.[date];
    const minutes = adjustment?.planId === plan.id && adjustment.sessionId === session.id ? adjustment.durationMinutes : session.durationMinutes;
    rows.push({ kind: 'workout', id: session.id, title: session.title, time: workoutTime, done: false, detail: 'Workout · ' + minutes + ' min' });
  }
  for (const log of logs) rows.push({ kind: 'workout', id: log.id, title: log.title, time: workoutTime, done: true,
    detail: log.durationMinutes ? 'Workout logged · ' + log.durationMinutes + ' min' : 'Workout logged' });
  const month = date.slice(0, 7);
  const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  for (const bill of data.bills) {
    if (day.getDate() !== Math.min(last, bill.dueDay)) continue;
    const done = data.payments.some((payment) => payment.key === billKey(bill.id, month));
    if (done || month >= data.today.slice(0, 7)) rows.push({ kind: 'bill', id: bill.id, title: bill.name, time: '09:00',
      done, detail: (done ? 'Paid' : 'Bill due') + ' · R' + (bill.amountCents / 100).toFixed(2) });
  }
  const sections = groups.map((item) => {
    const entries = rows.filter((row) => (row.window ?? windowAt(groups, row.time)) === item.id)
      .sort((a,b) => (a.time ?? '').localeCompare(b.time ?? ''));
    const total = entries.filter((entry) => !entry.skipped).length;
    const done = entries.filter((entry) => entry.done).length;
    return { ...item, entries, total, done };
  }).filter((section) => section.entries.length || section.id !== 'anytime');
  return { sections, done: rows.filter((item) => item.done).length, total: rows.filter((item) => !item.skipped).length };
}
