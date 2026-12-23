import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { SpotifyDailyRecap } from '@/components/spotify/SpotifyDailyRecap';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Card } from '@/components/ui/Card';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { DayArc, useLocalClock } from '@/components/ui/DayArc';
import { dailyGoalsFor } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { InstallLuminaryCard } from '@/components/web/InstallLuminaryCard';
import { useGrowth } from '@/hooks/useGrowth';
import { useSpotifyAuth } from '@/hooks/useSpotifyAuth';
import { formatHomeDate, isRitualCompletedForDate, selectDailyRitualSignals } from '@/lib/dailyRitual';
import { habitDayLog } from '@/lib/habits';
import { nextPlannedMeal } from '@/lib/meals/planPresentation';
import { localDateKey } from '@/lib/meals/dates';
import { calculateMealTotals } from '@/lib/meals/totals';
import { mergeTransactions, transactionsForMonth } from '@/lib/monthlySpending';
import { fetchRecap } from '@/lib/spotify';
import { isSpotifyRecapEligible } from '@/lib/spotifyRecap';
import { useAuthStore } from '@/stores/useAuthStore';
import { useDailySignalsStore } from '@/stores/useDailySignalsStore';
import { useDecisionStore } from '@/stores/useDecisionStore';
import { useGrowthStore } from '@/stores/useGrowthStore';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useProductionStore } from '@/stores/useProductionStore';
import { useRitualStore } from '@/stores/useRitualStore';

export default function TodayScreen() {
  const router = useRouter();
  const now = useLocalClock();
  const groceryAllowance = useProductionStore((state) => state.groceryAllowance);
  const nextTask = useProductionStore((state) => state.dailyTasks.find((task) => !task.completedOn && task.dueDate === localDateKey(now)));
  const { width, fontScale } = useWindowDimensions();
  const sideBySide = width / fontScale >= 350;
  const { date, today, progress, records, expenses, habits, wallet } = useGrowth();
  const owner = useAuthStore((s) => s.user?.id);
  const displayName = useAuthStore((s) => s.displayName);
  const checkToday = useGrowthStore((s) => s.checkToday);
  const toggleHabit = useProductionStore((s) => s.toggleHabitCompletion);
  const recordDecision = useDecisionStore((s) => s.record);
  const workoutPlan = useProductionStore((s) => s.workoutPlans[0]);
  const workoutAdjustment = useProductionStore((s) => s.workoutAdjustments?.[today]);
  const adjustWorkoutDay = useProductionStore((s) => s.adjustWorkoutDay);
  const [workoutMinutes, setWorkoutMinutes] = useState<number | null>(null);
  const mealsUser = useMealsStore(activeMealsUser);
  const ensureNutritionTarget = useMealsStore((s) => s.ensureTarget);
  const ritualSession = useRitualStore((s) => s.session);
  const ritualHydrated = useRitualStore((s) => s.hasHydrated);
  const ensureRitual = useRitualStore((s) => s.ensureSession);
  const beginRitual = useRitualStore((s) => s.beginSession);
  const listeningTag = useDailySignalsStore((s) => s.musicTagCorrections[today]);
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
  const legacyCheckoffs = progress.filter(({ plan }) => plan.source === 'manual' && !plan.habitId && plan.action);
  const doneHabits = habitsToday.completed + legacyCheckoffs.filter(({ completed }) => completed.includes(today)).length;
  const totalHabits = habitsToday.total + legacyCheckoffs.length;
  const mealsToday = mealsUser?.meals.filter((meal) => meal.localDate === today) ?? [];
  const calories = Math.round(calculateMealTotals(mealsToday).calories);
  const foodPreferences = useTrackerPreferences((state) => state.values.meals);
  const caloriesTarget = dailyGoalsFor(foodPreferences, mealsUser?.targets[today] ?? null)?.calories;
  const upcomingMeal = nextPlannedMeal(mealsUser?.plans ?? [], mealsUser?.meals ?? [], today, now);
  const moneyHistory = mergeTransactions(
    expenses.map(({ id, transactionDate, amount }) => ({ id, date: transactionDate, amount })),
    wallet.transactions.map(({ id, transaction_date, amount }) => ({ id, date: transaction_date, amount: Number(amount) })),
  );
  const monthLogged = transactionsForMonth(moneyHistory, date).reduce((total, item) => total + item.amount, 0);
  const workoutIndex = workoutPlan?.scheduledWeekdays?.indexOf(date.getDay()) ?? -1;
  const workout = workoutIndex >= 0 ? workoutPlan?.sessions?.[workoutIndex] : undefined;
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
    <WorkspaceScreen title={greeting(now, displayName)} description={formatHomeDate(date)}
      masthead={<Text style={[type.headlineSm, styles.title]}>Luminary</Text>}
      action={
      <Pressable accessibilityRole="button" accessibilityLabel="Profile" style={styles.avatar}
        onPress={() => router.push('/(tabs)/profile')}>
        <Text style={[type.titleMd, styles.title]}>{displayName?.trim()[0]?.toUpperCase() ?? '•'}</Text>
      </Pressable>
    }>
      <DayArc now={now} />
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={[type.headlineSm, styles.sectionTitle]}>Quick log</Text>
        <View style={styles.captureRow}>
          <Capture icon="meals" label="Meal" featured onPress={() => router.navigate({ pathname: '/(tabs)/meals', params: { capture: '1', mode: 'today' } })} />
          <Capture icon="money" label="Expense" onPress={() => router.navigate({ pathname: '/(tabs)/money', params: { capture: '1' } })} />
          <Capture icon="edit" label="Note" onPress={() => router.push({ pathname: '/tasks-notes', params: { capture: 'note' } })} />
          <Capture icon="check" label="To-do" onPress={() => router.push({ pathname: '/tasks-notes', params: { capture: 'task' } })} />
        </View>
        <Text accessibilityRole="header" style={[type.headlineSm, styles.sectionTitle]}>My trackers</Text>
        <DashboardCard icon="meals" label="Meals" featured onPress={() => router.navigate('/(tabs)/meals')}
          footer={upcomingMeal ? <GoalButton label="Log planned meal" onPress={() => router.push({
            pathname: '/meals/recipe',
            params: { id: upcomingMeal.recipeId ?? 'missing', entryId: upcomingMeal.id },
          })} /> : null}>
          {caloriesTarget || mealsToday.length ? (
            <Text style={[type.displaySm, styles.metric]}>
              {calories.toLocaleString()} <Text style={[type.bodyMd, styles.muted]}>
                {caloriesTarget ? `/ ${caloriesTarget.toLocaleString()} kcal` : 'kcal logged'}
              </Text>
            </Text>
          ) : <Text style={[type.bodyMd, styles.muted]}>No meals logged today</Text>}
          {caloriesTarget ? <ProgressBar value={calories} max={caloriesTarget} style={styles.calorieTrack} /> : null}
          {upcomingMeal ? (
            <Text style={[type.bodySm, styles.muted]}>
              Next planned · <Text style={styles.title}>{upcomingMeal.name}</Text>
            </Text>
          ) : null}
        </DashboardCard>

        <View style={[styles.stack, sideBySide && styles.tilePair]}>
          <DashboardCard icon="health" label="Workouts" style={sideBySide ? styles.pairedTile : undefined}
            onPress={() => router.navigate('/(tabs)/health')}
            footer={plannedWorkout ? <GoalButton label="Change workout time" onPress={() => setWorkoutMinutes(currentMinutes)} /> : null}>
            {plannedWorkout ? <>
              <Text style={[type.headlineSm, styles.metric]}>{currentMinutes} min</Text>
              <Text style={[type.bodySm, styles.muted]}>{workout.title}</Text>
            </> : <Text style={[type.bodyMd, styles.muted]}>{workoutLogged ? 'Workout logged today' : 'No workout scheduled today'}</Text>}
          </DashboardCard>
          <DashboardCard icon="money" label="Budget" style={sideBySide ? styles.pairedTile : undefined}
            onPress={() => router.navigate('/(tabs)/money')}>
            {groceryAllowance ? <Text style={[type.bodyMd, styles.muted]}>{formatRand(groceryRemaining(groceryAllowance, expenses, today))} left for groceries</Text> : spendingLoading ? <Text style={[type.bodyMd, styles.muted]}>Loading spending…</Text> : <>
              <Text style={[type.headlineSm, styles.metric]}>
                {monthLogged.toLocaleString('en-ZA', { style: 'currency', currency: 'ZAR', maximumFractionDigits: 0 })}
              </Text>
              <Text style={[type.bodySm, styles.muted]}>Logged this month</Text>
            </>}
          </DashboardCard>
        </View>

        <DashboardCard icon="journal" label="Tasks & notes" onPress={() => router.push('/tasks-notes')}>
          <Text style={[type.bodyMd, styles.muted]}>{nextTask?.title ?? 'Open your to-dos and quick notes'}</Text>
        </DashboardCard>

        <DashboardCard icon="heart" label="Mood & music" onPress={() => router.push('/mood')}>
          <Text style={[type.bodyMd, styles.muted]}>Check in or see today’s listening</Text>
        </DashboardCard>

        <DashboardCard icon="journal" label="Journal" onPress={() => router.navigate('/(tabs)/journal')}>
          <Text style={[type.bodyMd, styles.muted]}>{records.journal.has(today) ? 'Note saved today' : 'No note yet today'}</Text>
        </DashboardCard>
      </View>

      <Card style={styles.stack}>
        <View style={styles.spread}>
          <Text accessibilityRole="header" style={[type.headlineSm, styles.sectionTitle]}>Habits</Text>
          <GoalButton label="View habits" onPress={() => router.push('/habits')} />
        </View>
        {totalHabits ? <Text accessibilityLiveRegion="polite" style={[type.bodyMd, styles.muted]}>{doneHabits} of {totalHabits} done today</Text> : null}
        {habitsToday.entries.map(({ habit, done, skipped }) => (
          <HabitCheck key={habit.id} name={habit.name} done={done} skipped={skipped} onPress={() => {
            toggleHabit(habit.id, today);
            recordDecision({ domain: 'habits', action: 'commitment', outcome: done ? 'undone' : 'completed', localDate: today });
          }} />
        ))}
        {legacyCheckoffs.map(({ goal, plan, completed }) => (
          <HabitCheck key={goal.id} name={plan.action} done={completed.includes(today)}
            onPress={() => checkToday(goal.id, !completed.includes(today))} />
        ))}
        {!habitsToday.entries.length && !legacyCheckoffs.length ? <Text style={[type.bodyMd, styles.muted]}>No habits scheduled today.</Text> : null}
      </Card>

      {spotify.isConnected && isSpotifyRecapEligible(recap.data) ? (
        <SpotifyDailyRecap recap={recap.data} compact
          correctedListeningTag={listeningTag}
          onOpenSummary={() => router.push('/music')}
        />
      ) : (
        <DashboardCard icon="headphones" label="Listening today" onPress={() => router.push('/music')}>
          <Text style={[type.bodyMd, styles.muted]}>
            {!spotify.isConnected ? 'Connect Spotify for your recap'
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

      {workout && workoutPlan && workoutMinutes != null ? (
        <ActionSheet title="Time for today’s workout" visible onClose={() => setWorkoutMinutes(null)}>
          {[...new Set([15, 25, 40, 55, 60, workout.durationMinutes, workoutMinutes])].sort((a, b) => a - b).map((minutes) => (
            <GoalButton key={minutes} label={`${minutes} min`} primary={minutes === workoutMinutes}
              onPress={() => setWorkoutMinutes(minutes)} />
          ))}
          <GoalButton label="Save for today" onPress={() => {
            adjustWorkoutDay(today, { planId: workoutPlan.id, sessionId: workout.id, durationMinutes: workoutMinutes,
              intensity: activeAdjustment?.intensity ?? workoutPlan.intensity ?? 'standard', reason: 'time' });
            setWorkoutMinutes(null);
          }} />
        </ActionSheet>
      ) : null}

      <InstallLuminaryCard />
    </WorkspaceScreen>
  );
}

function greeting(now: Date, name: string | null) {
  const hour = now.getHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const preferred = name?.trim().split(/\s+/)[0];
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

function HabitCheck({ name, done, skipped = false, onPress }: {
  name: string; done: boolean; skipped?: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={skipped ? `${name}, skipped` : name}
      accessibilityState={{ checked: done, disabled: skipped }} disabled={skipped} style={styles.habit} onPress={onPress}>
      <View style={[styles.habitIcon, done && styles.habitDone]}>
        <Icon name={done ? 'check' : 'calendar'} color={done ? palette.onPrimary : palette.onSurfaceVariant} size={18} />
      </View>
      <Text style={[type.bodyMd, styles.sectionTitle]}>{name}</Text>
      {skipped ? <Text style={[type.bodySm, styles.muted]}>Skipped</Text> : null}
    </Pressable>
  );
}

function DashboardCard({ icon, label, onPress, children, featured, footer, style }: {
  icon: IconName;
  label: string;
  onPress: () => void;
  children: ReactNode;
  featured?: boolean;
  footer?: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <Card variant={featured ? 'featured' : 'default'} style={[styles.tile, style]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.tileLink, pressed && styles.pressed]}>
        <View style={styles.tileHeader}>
          <Icon name={icon} color={palette.primary} size={18} />
          <Text style={[type.titleMd, styles.sectionTitle]}>{label}</Text>
          <View style={styles.forward}><Icon name="back" size={16} color={palette.onSurfaceVariant} /></View>
        </View>
        {children}
      </Pressable>
      {footer ? <View style={styles.tileFooter}>{footer}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  capture: { flex: 1, minWidth: 64, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  captureIcon: { width: 62, height: 62, borderRadius: radii.pill, backgroundColor: palette.surfaceContainer,
    alignItems: 'center', justifyContent: 'center' },
  captureFeatured: { backgroundColor: palette.action },
  avatar: { width: 48, height: 48, borderRadius: radii.pill, backgroundColor: palette.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' },
  captureRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.xs },
  stack: { gap: spacing.sm },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { color: palette.onSurface },
  sectionTitle: { color: palette.onSurface, flex: 1 },
  muted: { color: palette.onSurfaceVariant },
  habit: { minHeight: spacing['2xl'], flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.sm },
  tile: { padding: 0, minWidth: 0 },
  tilePair: { flexDirection: 'row' },
  pairedTile: { flex: 1 },
  tileHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tileLink: { flexGrow: 1, minHeight: spacing['3xl'], padding: spacing.md, gap: spacing.sm },
  tileFooter: { paddingHorizontal: spacing.xs, paddingBottom: spacing.xs },
  metric: { color: palette.onSurface, fontVariant: ['tabular-nums'] },
  calorieTrack: { backgroundColor: palette.surfaceContainerHighest },
  pressed: { opacity: 0.7 },
  forward: { transform: [{ rotate: '180deg' }] },
  habitIcon: { alignItems: 'center', justifyContent: 'center', width: spacing.xl, height: spacing.xl, borderRadius: radii.sm, backgroundColor: palette.surfaceContainerHighest },
  habitDone: { backgroundColor: palette.primary },
});
