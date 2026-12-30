import { workoutForDate } from '@/lib/workoutPlanEditing';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useProductionStore } from '@/stores/useProductionStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { localDateKey } from '@/lib/meals/dates';
import { plannedTime } from '@/lib/meals/planPresentation';
import { workoutTime } from '@/lib/agenda';
import { windowGroups } from '@/lib/dayWindows';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { habitDayLog } from '@/lib/habits';
import { shiftDay } from '@/lib/growth';
import { reminderTime, type ReminderItem } from '@/lib/trackerReminders';
import { useAuthStore } from '@/stores/useAuthStore';

const source = 'luminary_tracker';

const routes = { meals: '/(tabs)/meals', habits: '/habits', workouts: '/(tabs)/health', bills: '/(tabs)/money', tasks: '/tasks-notes' } as const;
let queue = Promise.resolve();

export function useTrackerReminders(owner: string | null, restoring: boolean) {
  const router = useRouter();
  const settings = useProductionStore((s) => s.reminders);
  const tasks = useProductionStore((s) => s.dailyTasks);
  const bills = useProductionStore((s) => s.monthlyBills);
  const payments = useProductionStore((s) => s.billPayments);
  const mealTimes = useTrackerPreferences((s) => s.values.meals?.mealTimes);
  const schedule = useTrackerPreferences((s) => s.values.work);
  const habits = useProductionStore((s) => s.habits);
  const workout = useProductionStore((s) => s.workoutPlans[0]);
  const workouts = useProductionStore((s) => s.workoutLogs);
  const user = useMealsStore(activeMealsUser);
  const mealPlans = user?.plans;
  const meals = user?.meals;
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') setTick((value) => value + 1); });
    const click = Notifications.addNotificationResponseReceivedListener((event) => {
      const data = event.notification.request.content.data;
      if (data?.source === source && data.owner === useAuthStore.getState().user?.id && typeof data.tracker === 'string') {
        const route = routes[data.tracker as keyof typeof routes];
        if (route) router.push(route);
      }
    });
    return () => { sub.remove(); click.remove(); };
  }, [router]);

  useEffect(() => {
    if (Platform.OS === 'web' || restoring) return;
    let cancelled = false;
    queue = queue.catch(() => {}).then(async () => {
      if (cancelled) return;
      const now = new Date();
      const items: ReminderItem[] = [];
      const next = Array.from({ length: 14 }, (_, index) => shiftDay(now, index));
      if (owner && Object.values(settings.enabled).some(Boolean) && (await Notifications.getPermissionsAsync()).granted) {
        for (const day of next) {
          const date = localDateKey(day);
          const month = date.slice(0, 7);
          if (settings.enabled.meals) for (const entry of mealPlans?.flatMap((plan) => plan.entries) ?? []) {
            if (entry.localDate === date && !meals?.some((meal) => meal.planEntryId === entry.id)) {
              items.push({ id: entry.id, tracker: 'meals', date, time: plannedTime(entry.mealType, mealTimes) });
            }
          }
          const groups = windowGroups(schedule, date);
          if (settings.enabled.habits) for (const { habit, done, skipped } of habitDayLog(habits, date).entries) {
            const group = groups.find((item) => item.id === habit.schedule?.timeWindow);
            if (!done && !skipped && group?.start) items.push({
              id: habit.id, tracker: 'habits', date, time: group.start,
            });
          }
          const workoutSession = workoutForDate(workout?.sessions?.[workout.scheduledWeekdays?.indexOf(day.getDay()) ?? -1], workout?.dayEdits?.[date]);
          if (settings.enabled.workouts && workoutSession && !workouts.some((log) => log.plannedSessionId === workoutSession.id && log.workoutDate === date))
            items.push({ id: workoutSession.id, tracker: 'workouts', date, time: workoutTime });
          if (settings.enabled.bills) for (const bill of bills) {
            const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
            if (day.getDate() === Math.min(last, bill.dueDay) && !payments.some((payment) => payment.key === bill.id + ':' + month))
              items.push({ id: bill.id, tracker: 'bills', date, time: '09:00' });
          }
          if (settings.enabled.tasks) for (const task of tasks) {
            if (task.dueDate === date && !task.completedOn && task.reminderTime)
              items.push({ id: task.id, tracker: 'tasks', date, time: task.reminderTime });
          }
        }
      }
      const desired = new Map(items.flatMap((item) => {
        const at = reminderTime(item, settings);
        return at > now ? [[owner + ':' + item.tracker + ':' + item.id + ':' + item.date + ':' + at.toISOString(), { item, at }] as const] : [];
      }).sort((a, b) => a[1].at.getTime() - b[1].at.getTime()).slice(0, 50));
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      if (cancelled) return;
      for (const notice of scheduled) {
        if (notice.content.data?.source !== source) continue;
        if (!desired.delete(notice.identifier)) await Notifications.cancelScheduledNotificationAsync(notice.identifier);
      }
      for (const [identifier, { item, at }] of desired) {
        if (cancelled) break;
        await Notifications.scheduleNotificationAsync({
          identifier, content: { title: 'Luminary', body: 'You have something on your plan.',
            data: { source, owner, tracker: item.tracker } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
        });
      }
    }).catch((error) => console.warn('[reminders] Could not update reminders', error instanceof Error ? error.message : error));
    return () => { cancelled = true; };
  }, [owner, restoring, settings, tasks, bills, payments, habits, schedule, workout, workouts, mealPlans, mealTimes, meals, tick]);
}
