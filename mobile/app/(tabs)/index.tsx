import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { GoalButton } from '@/components/growth/GoalButton';
import { SpotifyDailyRecap } from '@/components/spotify/SpotifyDailyRecap';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { WorkspaceScreen } from '@/components/ui/WorkspaceScreen';
import { InstallLuminaryCard } from '@/components/web/InstallLuminaryCard';
import { useGrowth } from '@/hooks/useGrowth';
import { useSpotifyAuth } from '@/hooks/useSpotifyAuth';
import { formatHomeDate, isRitualCompletedForDate, selectDailyRitualSignals } from '@/lib/dailyRitual';
import { goalSources } from '@/lib/growth';
import { scheduledHabitsForDate } from '@/lib/habits';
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
  const { date, today, progress, records } = useGrowth();
  const owner = useAuthStore((s) => s.user?.id);
  const checkToday = useGrowthStore((s) => s.checkToday);
  const [lastChecked, setLastChecked] = useState<{ id: string; date: string }>();
  const habits = useProductionStore((s) => s.habits);
  const toggleHabit = useProductionStore((s) => s.toggleHabitCompletion);
  const recordDecision = useDecisionStore((s) => s.record);
  const workoutPlan = useProductionStore((s) => s.workoutPlans[0]);
  const workoutAdjustment = useProductionStore((s) => s.workoutAdjustments?.[today]);
  const adjustWorkoutDay = useProductionStore((s) => s.adjustWorkoutDay);
  const [workoutMinutes, setWorkoutMinutes] = useState<number | null>(null);
  const meals = useMealsStore(activeMealsUser)?.meals;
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

  useEffect(() => {
    if (ritualHydrated) ensureRitual(today);
  }, [ensureRitual, ritualHydrated, today]);

  const ritualDone = ritualHydrated && isRitualCompletedForDate(ritualSession, today);
  const ritualStarted = ritualSession.localDate === today && ritualSession.status === 'in_progress';
  const scheduled = scheduledHabitsForDate(habits, today);
  const focus = progress.find((item) => lastChecked?.date === today && item.goal.id === lastChecked.id)
    ?? progress.find((item) => item.plan.action && !item.completed.includes(today) && item.completed.length < item.target)
    ?? progress.find((item) => !item.plan.action)
    ?? progress[0];
  const doneToday = focus?.completed.includes(today) ?? false;
  const focusRoute = focus ? goalSources[focus.plan.source].route : null;
  const workoutIndex = workoutPlan?.scheduledWeekdays?.indexOf(date.getDay()) ?? -1;
  const workout = workoutIndex >= 0 ? workoutPlan?.sessions?.[workoutIndex] : undefined;
  const activeAdjustment = workoutAdjustment && workoutAdjustment.planId === workoutPlan?.id &&
    workoutAdjustment.sessionId === workout?.id ? workoutAdjustment : undefined;
  const currentMinutes = activeAdjustment?.durationMinutes ?? workout?.durationMinutes;

  function startCheckIn() {
    const signals = selectDailyRitualSignals({
      now: new Date(),
      loggedMealTypes: meals?.filter((meal) => meal.localDate === today).map((meal) => meal.mealType) ?? [],
      purchaseCount: records.money.has(today) ? 1 : 0,
      workoutPlanned: Boolean(workout),
      workoutCompleted: records.health.has(today),
      workoutLabel: workout?.title,
    });
    beginRitual(today, signals.map((signal) => signal.id));
    router.push('/ritual');
  }

  return (
    <WorkspaceScreen title="Today" description={formatHomeDate(date)}>
      <Card variant="featured" style={styles.stack}>
        {focus ? (
          <>
            <Text style={[type.bodySm, styles.muted]}>{focus.plan.title}</Text>
            <Text accessibilityRole="header" style={[type.headlineLg, styles.title]}>{focus.plan.action || 'Set a first step'}</Text>
            {focus.plan.action ? <>
              <Text style={[type.bodyMd, doneToday ? styles.complete : styles.muted]}>
                {doneToday ? 'Recorded today · ' : ''}{focus.completed.length} of {focus.target} days this week
              </Text>
              <ProgressBar value={focus.completed.length} max={focus.target} />
              {focusRoute ? (
                <GoalButton label={doneToday ? 'View log' : goalSources[focus.plan.source].action}
                  onPress={() => router.navigate(focusRoute)} primary={!doneToday} />
              ) : (
                <GoalButton label={doneToday ? 'Undo check-off' : 'Mark done'}
                  onPress={() => { setLastChecked({ id: focus.goal.id, date: today }); checkToday(focus.goal.id, !doneToday); }} primary={!doneToday} />
              )}
            </> : (
              <GoalButton label="Choose an action" onPress={() => router.navigate({ pathname: '/(tabs)/growth', params: { edit: focus.goal.id } })} primary />
            )}
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[type.headlineLg, styles.title]}>What would you like to work on?</Text>
            <GoalButton label="Add a goal" onPress={() => router.navigate({ pathname: '/(tabs)/growth', params: { edit: 'new' } })} primary />
          </>
        )}
        {focus ? <GoalButton label="See weekly progress" onPress={() => router.navigate('/(tabs)/growth')} /> : null}
      </Card>

      <Card style={styles.stack}>
        <View style={styles.spread}>
          <Text accessibilityRole="header" style={[type.headlineSm, styles.sectionTitle]}>Habits</Text>
          <GoalButton label="View habits" onPress={() => router.push('/habits')} />
        </View>
        {scheduled.length ? scheduled.slice(0, 3).map((habit) => {
          const done = habit.completedOn.includes(today);
          return (
            <Pressable
              key={habit.id}
              accessibilityRole="checkbox"
              aria-checked={done}
              accessibilityState={{ checked: done }}
              style={styles.habit}
              onPress={() => {
                toggleHabit(habit.id, today);
                recordDecision({ domain: 'habits', action: 'commitment', outcome: done ? 'undone' : 'completed', localDate: today });
              }}
            >
              <View style={[styles.habitIcon, done && styles.habitDone]}>
                <Icon name={done ? 'check' : 'calendar'} color={done ? palette.onPrimary : palette.onSurfaceVariant} size={18} />
              </View>
              <Text style={[type.bodyMd, styles.sectionTitle]}>{habit.name}</Text>
            </Pressable>
          );
        }) : <Text style={[type.bodyMd, styles.muted]}>Nothing scheduled today.</Text>}
      </Card>

      <Card variant="recessed" style={styles.spread}>
        <View style={styles.sectionTitle}>
          <Text accessibilityRole="header" style={[type.headlineSm, styles.title]}>Evening check-in</Text>
          <Text style={[type.bodySm, styles.muted]}>{ritualDone ? 'Saved for today' : 'About a minute'}</Text>
        </View>
        {ritualDone ? <GoalButton label="View check-in" onPress={() => router.push({ pathname: '/ritual/summary', params: { review: '1' } })} />
          : <GoalButton label={ritualStarted ? 'Resume' : 'Start'} onPress={startCheckIn} />}
      </Card>

      {workout && currentMinutes && !records.health.has(today) ? (
        <Card variant="recessed" style={styles.spread}>
          <View style={styles.sectionTitle}>
            <Text accessibilityRole="header" style={[type.headlineSm, styles.title]}>{workout.title}</Text>
            <Text style={[type.bodySm, styles.muted]}>{currentMinutes} min planned</Text>
          </View>
          <GoalButton label="Change time" onPress={() => setWorkoutMinutes(currentMinutes)} />
        </Card>
      ) : null}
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

      {isSpotifyRecapEligible(recap.data) ? (
        <SpotifyDailyRecap recap={recap.data} compact
          correctedListeningTag={listeningTag}
          onOpenSummary={() => router.push('/music')}
        />
      ) : spotify.isConnected && recap.isError ? (
        <GoalButton label="Retry listening recap" onPress={() => void recap.refetch()} />
      ) : null}
      <InstallLuminaryCard />
    </WorkspaceScreen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { color: palette.onSurface },
  sectionTitle: { color: palette.onSurface, flex: 1 },
  muted: { color: palette.onSurfaceVariant },
  complete: { color: palette.tertiary },
  habit: { minHeight: spacing['2xl'], flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.sm },
  habitIcon: { alignItems: 'center', justifyContent: 'center', width: spacing.xl, height: spacing.xl, borderRadius: radii.sm, backgroundColor: palette.surfaceContainerHighest },
  habitDone: { backgroundColor: palette.primary },
});
