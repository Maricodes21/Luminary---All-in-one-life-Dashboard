import { workoutForDate } from '@/lib/workoutPlanEditing';
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { SpotifyDailyRecap } from '@/components/spotify/SpotifyDailyRecap';
import { Card } from '@/components/ui/Card';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { DayArc, useLocalClock } from '@/components/ui/DayArc';
import { billKey } from '@/lib/budgetLedger';
import { dailyGoalsFor } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { InstallLuminaryCard } from '@/components/web/InstallLuminaryCard';
import { useGrowth } from '@/hooks/useGrowth';
import { useSpotifyAuth } from '@/hooks/useSpotifyAuth';
import { formatHomeDate, isRitualCompletedForDate, selectDailyRitualSignals } from '@/lib/dailyRitual';
import { habitDayLog } from '@/lib/habits';
import { nextPlannedMeal, plannedTime } from '@/lib/meals/planPresentation';
import { calculateMealTotals } from '@/lib/meals/totals';
import { mergeTransactions, transactionsForMonth } from '@/lib/monthlySpending';
import { fetchRecap } from '@/lib/spotify';
import { isSpotifyRecapEligible } from '@/lib/spotifyRecap';
import { useAuthStore } from '@/stores/useAuthStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useProductionStore } from '@/stores/useProductionStore';
import { useRitualStore } from '@/stores/useRitualStore';

export default function TodayScreen() {
  const router = useRouter();
  const now = useLocalClock();
  const groceryAllowance = useProductionStore((state) => state.groceryAllowance);
  const tasks = useProductionStore((s) => s.dailyTasks);
  const notes = useProductionStore((s) => s.quickNotes);
  const nextTask = tasks.filter((task) => !task.completedOn).sort((a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    (a.reminderTime ?? '24:00').localeCompare(b.reminderTime ?? '24:00'))[0];
  const recentNote = notes.reduce<typeof notes[number] | undefined>((latest, note) =>
    !latest || note.updatedAt > latest.updatedAt ? note : latest, undefined);
  const { date, today, progress, records, expenses, habits, wallet } = useGrowth();
  const bills = useProductionStore((s) => s.monthlyBills);
  const payments = useProductionStore((s) => s.billPayments);
  const nextBill = bills.filter((bill) => !payments.some((item) => item.key === billKey(bill.id, today.slice(0, 7))))
    .sort((a,b) => a.dueDay - b.dueDay)[0];
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const due = nextBill && Math.min(lastDay, nextBill.dueDay);
  const owner = useAuthStore((s) => s.user?.id);
  const identity = useProductionStore((s) => s.profileSettings.displayName);
  const profileName = useAuthStore((s) => s.displayName);
  const preferred = useAuthStore((s) => s.user?.user_metadata?.display_name);
  const displayName = profileName?.trim() || identity?.trim() ||
    (profileName == null && typeof preferred === 'string' ? preferred.trim() : '');
  const workoutPlan = useProductionStore((s) => s.workoutPlans[0]);
  const workoutAdjustment = useProductionStore((s) => s.workoutAdjustments?.[today]);
  const mealsUser = useMealsStore(activeMealsUser);
  const ensureNutritionTarget = useMealsStore((s) => s.ensureTarget);
  const ritualSession = useRitualStore((s) => s.session);
  const ritualHydrated = useRitualStore((s) => s.hasHydrated);
  const ensureRitual = useRitualStore((s) => s.ensureSession);
  const beginRitual = useRitualStore((s) => s.beginSession);
  const mood = useProductionStore((s) => s.moodCheckins.find((item) => item.date === today));
  const moodLabel = mood ? mood.mood[0].toUpperCase() + mood.mood.slice(1) : 'Check in';
  const editMood = () => router.push({ pathname: '/mood', params: { id: mood?.id ?? '', from: 'music' } });
  const spotify = useSpotifyAuth();
  const recap = useQuery({
    queryKey: ['spotify-recap', today, owner],
    queryFn: () => fetchRecap(process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? '', today),
    enabled: Boolean(owner && spotify.isConnected),
    staleTime: 60 * 60 * 1000,
  });
  const listeningTotals = recap.data ? `${recap.data.minutesListened} min · ${recap.data.trackCount} plays` : null;

  useEffect(() => {
    if (ritualHydrated) ensureRitual(today);
  }, [ensureRitual, ritualHydrated, today]);

  useEffect(() => {
    if (mealsUser?.profile) ensureNutritionTarget();
  }, [ensureNutritionTarget, mealsUser?.profile, today]);

  const ritualDone = ritualHydrated && isRitualCompletedForDate(ritualSession, today);
  const ritualStarted = ritualSession.localDate === today && ritualSession.status === 'in_progress';
  const habitsToday = habitDayLog(habits, today);
  const legacyCheckoffs = progress.filter(({ plan }) => plan.source === 'manual' && !plan.habitId && !plan.paused && plan.action);
  const doneHabits = habitsToday.completed + legacyCheckoffs.filter(({ completed }) => completed.includes(today)).length;
  const nextHabit = habitsToday.entries.find((entry) => !entry.done && !entry.skipped)?.habit;
  const nextCheckoff = legacyCheckoffs.find(({ completed }) => !completed.includes(today));
  const totalHabits = habitsToday.total + legacyCheckoffs.length;
  const mealsToday = mealsUser?.meals.filter((meal) => meal.localDate === today) ?? [];
  const calories = Math.round(calculateMealTotals(mealsToday).calories);
  const foodPreferences = useTrackerPreferences((state) => state.values.meals);
  const caloriesTarget = dailyGoalsFor(foodPreferences, mealsUser?.targets[today] ?? null)?.calories;
  const upcomingMeal = nextPlannedMeal(mealsUser?.plans ?? [], mealsUser?.meals ?? [], today, now, foodPreferences?.mealTimes);
  const moneyHistory = mergeTransactions(
    expenses.map(({ id, transactionDate, amount }) => ({ id, date: transactionDate, amount })),
    wallet.transactions.map(({ id, transaction_date, amount }) => ({ id, date: transaction_date, amount: Number(amount) })),
  );
  const monthLogged = transactionsForMonth(moneyHistory, date).reduce((total, item) => total + item.amount, 0);
  const workoutIndex = workoutPlan?.scheduledWeekdays?.indexOf(date.getDay()) ?? -1;
  const workout = workoutForDate(workoutIndex >= 0 ? workoutPlan?.sessions?.[workoutIndex] : undefined, workoutPlan?.dayEdits?.[today]);
  const activeAdjustment = workoutAdjustment && workoutAdjustment.planId === workoutPlan?.id &&
    workoutAdjustment.sessionId === workout?.id ? workoutAdjustment : undefined;
  const currentMinutes = activeAdjustment?.durationMinutes ?? workout?.durationMinutes;
  const workoutLogged = records.health.has(today);
  const plannedWorkout = !workoutLogged && workout && currentMinutes;
  const spendingLoading = wallet.isLoading && !moneyHistory.length;

  function startCheckIn() {
    const signals = selectDailyRitualSignals({
      now: new Date(),
      loggedMealTypes: mealsToday.map((meal) => meal.mealType),
      purchaseCount: records.money.has(today) ? 1 : 0,
      workoutPlanned: Boolean(workout),
      workoutCompleted: records.health.has(today),
      workoutLabel: workout?.title,
    });
    beginRitual(today, signals.map((signal) => signal.id));
    router.push('/ritual');
  }

  return (
    <WorkspaceScreen compact title={greeting(now, displayName)} description={formatHomeDate(date)}
      masthead={<View style={styles.spread}><Icon name="sun" size={24} /><Text style={[type.headlineSm, styles.title]}>Luminary</Text></View>}
      action={
      <Pressable accessibilityRole="button" accessibilityLabel="Profile" style={styles.avatar}
        onPress={() => router.push('/(tabs)/profile')}>
        <Text style={[type.titleMd, styles.title]}>{displayName[0]?.toUpperCase() ?? '•'}</Text>
      </Pressable>
    }>
      <DayArc now={now} />
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={[type.headlineSm, styles.sectionTitle]}>Quick log</Text>
        <View style={styles.captureRow}>
          <Capture icon="meals" label="Meal" featured onPress={() => router.navigate({ pathname: '/(tabs)/meals', params: { capture: '1', mode: 'today' } })} />
          <Capture icon="money" label="Expense" onPress={() => router.navigate({ pathname: '/(tabs)/money', params: { capture: '1' } })} />
          <Capture icon="edit" label="Note" onPress={() => router.push({ pathname: '/tasks-notes', params: { capture: 'note' } })} />
          <Capture icon="tasks" label="Task" onPress={() => router.push({ pathname: '/tasks-notes', params: { capture: 'task' } })} />
        </View>
        <Text accessibilityRole="header" style={[type.headlineSm, styles.sectionTitle]}>My trackers</Text>
        <DashboardCard icon="meals" label="Meals" onPress={() => router.navigate({ pathname: '/(tabs)/meals', params: { mode: 'today' } })}>
          <View style={styles.spread}>
            <Text style={[type.bodySm, styles.muted]}>
              {calories.toLocaleString()}{caloriesTarget ? ' / ' + caloriesTarget.toLocaleString() : ''} kcal
            </Text>
            {caloriesTarget ? <ProgressBar value={calories} max={caloriesTarget} height={5} style={styles.calorieTrack} /> : null}
          </View>
          {upcomingMeal ? (
            <Text numberOfLines={1} style={[type.bodySm, styles.muted]}>
              Next planned · {plannedTime(upcomingMeal.mealType, foodPreferences?.mealTimes)} · {upcomingMeal.name}
            </Text>
          ) : null}
        </DashboardCard>

        <DashboardCard icon="check" label="Habits" onPress={() => router.push('/habits')}>
          <Text accessibilityLiveRegion="polite" numberOfLines={1} style={[type.bodySm, styles.muted]}>
            {totalHabits ? `${doneHabits} of ${totalHabits} done` : 'No habits scheduled today'}
            {nextHabit ? ` · ${nextHabit.name} next` : nextCheckoff ? ` · ${nextCheckoff.plan.action} next` : ''}
          </Text>
        </DashboardCard>

        <DashboardCard icon="gym" label="Workouts" onPress={() => router.navigate('/(tabs)/health')}>
          <Text numberOfLines={1} style={[type.bodySm, styles.muted]}>
            {plannedWorkout ? workout.title + ' · ' + currentMinutes + ' min' :
              workoutLogged ? 'Workout logged today' : 'No workout scheduled today'}
          </Text>
        </DashboardCard>
        <DashboardCard icon="money" label="Budget" onPress={() => router.navigate('/(tabs)/money')}>
          <Text numberOfLines={1} style={[type.bodySm, styles.muted]}>
            {nextBill && due ? [nextBill.name, formatRand(nextBill.amountCents), due === date.getDate() ? 'Due today' :
              (due < date.getDate() ? 'Overdue · ' : 'Due ') + due + ' ' + date.toLocaleDateString(undefined, { month: 'short' })].join(' · ')
              : groceryAllowance ? formatRand(groceryRemaining(groceryAllowance, expenses, today)) + ' left for groceries'
              : spendingLoading ? 'Loading spending…'
              : monthLogged.toLocaleString('en-ZA', { style: 'currency', currency: 'ZAR', maximumFractionDigits: 0 }) + ' logged this month'}
          </Text>
        </DashboardCard>
        <DashboardCard icon="edit" label="Tasks and Notes" onPress={() => router.push('/tasks-notes')}>
          <View style={styles.spread}>
            <Text style={[type.bodySm, styles.muted, styles.summary]} numberOfLines={1}>
              {nextTask?.title || recentNote?.title || recentNote?.body || 'Open your tasks and notes'}
            </Text>
            {nextTask?.dueDate ? <Text style={[type.labelMd, styles.muted]}>
              Due {nextTask.dueDate === today ? 'today' : new Date(nextTask.dueDate + 'T12:00').toLocaleDateString(undefined, {
                day: 'numeric', month: 'short', year: nextTask.dueDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
              })}
              {nextTask.reminderTime ? ' · ' + nextTask.reminderTime : ''}
            </Text> : null}
          </View>
        </DashboardCard>

      </View>

      {spotify.isConnected && isSpotifyRecapEligible(recap.data) ? (
        <SpotifyDailyRecap recap={recap.data} compact
          moodLabel={moodLabel} onEditMood={editMood}
          onOpenSummary={() => router.push('/music')}
        />
      ) : (
        <DashboardCard icon="headphones" label="Mood & music" onPress={() => router.push('/music')}
          footer={<GoalButton label={mood ? 'Edit mood · ' + moodLabel : 'Check in with your mood'} onPress={editMood} />}>
          <Text style={[type.titleMd, styles.title]}>Listening today</Text>
          <Text style={[type.bodyMd, styles.muted]}>
            {spotify.restoring ? 'Checking your connection…' : !spotify.isConnected ? 'Connect Spotify for your recap'
              : recap.isError ? 'Couldn’t load your listening'
              : recap.isFetching ? 'Checking today’s listening…'
              : listeningTotals ?? 'No plays recorded today'}
          </Text>
        </DashboardCard>
      )}

      <Card variant="recessed" style={styles.spread}>
        <View style={styles.sectionTitle}>
          <Text accessibilityRole="header" style={[type.headlineSm, styles.title]}>Evening check-in</Text>
          <Text style={[type.bodySm, styles.muted]}>{ritualDone ? 'Saved for today' : 'About a minute'}</Text>
        </View>
        {ritualDone ? <GoalButton label="View check-in" onPress={() => router.push({ pathname: '/ritual/summary', params: { review: '1' } })} />
          : <GoalButton label={ritualStarted ? 'Resume' : 'Start'} onPress={startCheckIn} />}
      </Card>

      <InstallLuminaryCard />
    </WorkspaceScreen>
  );
}

function greeting(now: Date, name: string | null) {
  const hour = now.getHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const preferred = name?.trim();
  return 'Good ' + part + (preferred ? ', ' + preferred : '');
}

function Capture({ icon, label, featured, onPress }: { icon: IconName; label: string; featured?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.capture}>
      <View style={[styles.captureIcon, featured && styles.captureFeatured]}>
        <Icon name={icon} color={palette.onAction} size={24} />
      </View>
      <Text style={[type.labelMd, styles.muted]}>{label}</Text>
    </Pressable>
  );
}

function DashboardCard({ icon, label, onPress, children, footer }: {
  icon: IconName; label: string; onPress: () => void; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <View style={styles.tile}>
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.tileLink, pressed && styles.pressed]}>
        <Icon name={icon} color={palette.primary} size={22} />
        <View style={styles.summary}>
          <Text style={[type.titleMd, styles.title]}>{label}</Text>
          {children}
        </View>
        <View style={styles.forward}><Icon name="back" size={17} color={palette.primary} /></View>
      </Pressable>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  capture: { flex: 1, minWidth: 60, alignItems: 'center', gap: 4, paddingVertical: 6 },
  captureIcon: { width: 50, height: 50, borderRadius: radii.pill, backgroundColor: palette.surfaceContainer,
    alignItems: 'center', justifyContent: 'center' },
  captureFeatured: { backgroundColor: palette.action },
  avatar: { width: 40, height: 40, borderRadius: radii.pill, backgroundColor: palette.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' },
  captureRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.xs },
  stack: { gap: 0 },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { color: palette.onSurface },
  sectionTitle: { color: palette.onSurface, flex: 1, marginTop: 4 },
  muted: { color: palette.onSurfaceVariant },
  tile: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.outlineVariant },
  summary: { flex: 1, minWidth: 0 },
  tileLink: { minHeight: 54, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  calorieTrack: { flex: 1, backgroundColor: palette.surfaceContainerHighest },
  pressed: { opacity: 0.7 },
  forward: { transform: [{ rotate: '180deg' }] },
});
