import { useEffect, useState } from 'react';
import { useHealthMetrics } from '@/hooks/useHealthMetrics';
import { useJournalEntries } from '@/hooks/useJournalEntries';
import { useWallet } from '@/hooks/useWallet';
import { localDateKey } from '@/lib/meals/dates';
import { goalWeek, shiftDay, weekStart, weeklyHabits } from '@/lib/growth';
import { useGrowthStore } from '@/stores/useGrowthStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useProductionStore } from '@/stores/useProductionStore';

export function useGrowth(weeksBack = 0) {
  const [today, setToday] = useState(() => localDateKey(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(localDateKey(new Date())), 30_000);
    return () => clearInterval(timer);
  }, []);
  const date = new Date(`${today}T12:00:00`);
  const week = shiftDay(weekStart(date), -7 * weeksBack);
  const goals = useGrowthStore((s) => s.goals);
  const habits = useProductionStore((s) => s.habits);
  const meals = useMealsStore(activeMealsUser)?.meals;
  const workoutLogs = useProductionStore((s) => s.workoutLogs);
  const journal = useProductionStore((s) => s.journalEntries);
  const expenses = useProductionStore((s) => s.expenses);
  const health = useHealthMetrics();
  const remoteJournal = useJournalEntries();
  const wallet = useWallet();
  const pending = { manual: false, meals: false, health: health.isLoading, journal: remoteJournal.isLoading, money: wallet.isLoading };
  const records = {
    meals: new Set(meals?.map((item) => item.localDate)),
    health: new Set([...workoutLogs.map((item) => item.workoutDate), ...health.workouts.map((item) => item.workout_date)]),
    journal: new Set([
      ...journal.filter((item) => !item.deletedAt).map((item) => localDateKey(new Date(item.writtenAt))),
      ...(remoteJournal.data ?? []).map((item) => localDateKey(new Date(item.written_at))),
    ]),
    money: new Set([...expenses.map((item) => item.transactionDate), ...wallet.transactions.map((item) => item.transaction_date)]),
  };
  const progress = goalWeek(goals, week, today, records, habits);
  const linkedIds = new Set(progress.flatMap(({ habitFamily }) => habitFamily.map(({ id }) => id)));
  const habitProgress = weeklyHabits(habits, week, today, linkedIds);
  return { date, today, week, remoteWorkouts: health.workouts, goals, habits, pending, records, progress, habitProgress, expenses, wallet };
}
