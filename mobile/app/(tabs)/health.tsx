import { TrackerTitle } from '@/components/ui/TrackerTitle';
import { WorkoutArt } from '@/components/health/WorkoutArt';
import { WeekDateStrip } from '@/components/meals/WeekDateStrip';
import { useLocalClock } from '@/components/ui/DayArc';
import { shiftDay, weekStart } from '@/lib/growth';
import { workoutTime } from '@/lib/agenda';
import { SelectField } from '@/components/onboarding/SelectField';
import { useRef, useMemo, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { ChoiceGroup } from '@/components/ui';
import { ExerciseVisual } from '@/components/health/ExerciseVisual';
import { useHealthMetrics } from '@/hooks/useHealthMetrics';
import {
  buildMixedWorkoutPlan,
  buildWorkoutPlan,
  type PlannedExercise,
  type PlannedExerciseAlternative,
  type WorkoutFocus,
  type WorkoutSession,
} from '@/lib/workoutPlanning';
import {
  useProductionStore,
  type DailyWorkoutAdjustment,
  type WorkoutPlan,
} from '@/stores/useProductionStore';
import { useGuidedWorkoutStore } from '@/stores/useGuidedWorkoutStore';
import { formatClock, warmupExercisesForSession } from '@/lib/guidedWorkout';
import { localDateKey } from '@/lib/meals/dates';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useDecisionStore } from '@/stores/useDecisionStore';

type HealthView = 'today' | 'setup' | 'plan';

const levels: WorkoutPlan['level'][] = ['beginner', 'steady', 'advanced'];
const durations = [20, 30, 35, 45];
const adjustmentDurations = [15, 25, 40];
const adjustmentReasons: { value: DailyWorkoutAdjustment['reason']; label: string }[] = [
  { value: 'time', label: 'Less time' },
  { value: 'energy', label: 'Different energy' },
  { value: 'recovery', label: 'Need recovery' },
  { value: 'equipment', label: 'Equipment changed' },
];
const focuses: { value: WorkoutFocus; label: string }[] = [
  { value: 'strength', label: 'Build strength' },
  { value: 'endurance', label: 'Improve endurance' },
  { value: 'mobility', label: 'Move better' },
  { value: 'energy', label: 'More energy' },
  { value: 'momentum', label: 'Stay consistent' },
];
const dayCategories: { value: WorkoutPlan['category']; label: string }[] = [
  { value: 'calisthenics', label: 'Home' },
  { value: 'gym', label: 'Gym' },
  { value: 'cardio', label: 'Run' },
  { value: 'cycling', label: 'Cycle' },
  { value: 'yoga', label: 'Yoga' },
];

export default function HealthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { workouts, latestMetric, isLoading } = useHealthMetrics();
  const workoutPlans = useProductionStore((state) => state.workoutPlans);
  const workoutLogs = useProductionStore((state) => state.workoutLogs);
  const createWorkoutPlan = useProductionStore((state) => state.createWorkoutPlan);
  const completeWorkout = useProductionStore((state) => state.completeWorkout);
  const adjustWorkoutDay = useProductionStore((state) => state.adjustWorkoutDay);
  const adjustWorkoutPlan = useProductionStore((state) => state.adjustWorkoutPlan);
  const rescheduleWorkoutDay = useProductionStore((state) => state.rescheduleWorkoutDay);
  const replaceWorkoutDay = useProductionStore((state) => state.replaceWorkoutDay);
  const recordDecision = useDecisionStore((state) => state.record);
  const startGuidedWorkout = useGuidedWorkoutStore((state) => state.startWorkout);
  const activeGuidedWorkout = useGuidedWorkoutStore((state) => state.active);
  const latestPlan = workoutPlans[0];
  const todayKey = localDateKey(useLocalClock());
  const savedTodayAdjustment = useProductionStore(
    (state) => state.workoutAdjustments?.[todayKey],
  );

  const [view, setView] = useState<HealthView>('today');
  const [planLoading, setPlanLoading] = useState<'opening' | 'building' | null>(null);
  const [categories, setCategories] = useState<WorkoutPlan['category'][]>(['calisthenics']);
  const [showDraft, setShowDraft] = useState(false);
  const category = categories[0] ?? 'calisthenics';
  const [level, setLevel] = useState<WorkoutPlan['level']>('steady');
  const [durationMinutes, setDurationMinutes] = useState(35);
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1, 2, 4, 6]);
  const [weeklyFocus, setWeeklyFocus] = useState<WorkoutFocus>('strength');
  const [connectOpen, setConnectOpen] = useState(false);
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustReason, setAdjustReason] = useState<DailyWorkoutAdjustment['reason']>('time');
  const [adjustDuration, setAdjustDuration] = useState(25);
  const [adjustIntensity, setAdjustIntensity] = useState<DailyWorkoutAdjustment['intensity']>('lighter');
  const [selectedSessionIndex, setSelectedSessionIndex] = useState(0);
  const [replacements, setReplacements] = useState<Record<string, PlannedExerciseAlternative>>({});

  const previewSessions = useMemo(
    () =>
      buildMixedWorkoutPlan({
        categories,
        level,
        durationMinutes,
        daysPerWeek: selectedWeekdays.length,
        seed: todayKey,
        weeklyFocus,
      }),
    [categories, durationMinutes, level, selectedWeekdays.length, todayKey, weeklyFocus],
  );
  const planSessions = useMemo(() => {
    if (hasCurrentWorkoutSessions(latestPlan?.sessions))
      return normalizeWorkoutVisuals(latestPlan.sessions);
    if (!latestPlan) return previewSessions.length ? previewSessions : buildWorkoutPlan({
      category: 'calisthenics', level: 'beginner', durationMinutes: 35, daysPerWeek: 1, availableEquipment: [],
    });
    return buildWorkoutPlan({
      category: latestPlan.category,
      level: latestPlan.level,
      durationMinutes: latestPlan.durationMinutes ?? 40,
      daysPerWeek: latestPlan.scheduledWeekdays?.length,
      weeklyFocus: latestPlan.weeklyFocus,
      seed: latestPlan.weekOf,
    });
  }, [latestPlan, previewSessions]);
  const schedule = latestPlan?.scheduledWeekdays?.length
    ? latestPlan.scheduledWeekdays
    : distributeWeekdays(planSessions.length);
  const [sessionDate, setSessionDate] = useState(todayKey);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [view]);
  const { session: requestedSession, date: requestedDate } = useLocalSearchParams<{ session?: string; date?: string }>();
  useEffect(() => {
    if (!requestedSession) return;
    const index = planSessions.findIndex((session) => session.id === requestedSession);
    if (index < 0) return;
    const day = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : todayKey;
    setSessionDate(day);
    setSelectedSessionIndex(index);
    setWorkoutOpen(true);
    router.setParams({ session: undefined, date: undefined });
  }, [requestedSession, requestedDate, todayKey, planSessions, router]);
  const weekday = new Date(todayKey + 'T12:00:00').getDay();
  const currentSessionIndex = findCurrentOrNextSession(schedule, weekday);
  const todaySessionIndex = schedule.indexOf(weekday);
  const featuredSession = planSessions[currentSessionIndex] ?? planSessions[0];
  const scheduledTodaySession = todaySessionIndex >= 0 ? planSessions[todaySessionIndex] : undefined;
  const todaySession =
    scheduledTodaySession && savedTodayAdjustment?.sessionId === scheduledTodaySession.id
      ? { ...scheduledTodaySession, durationMinutes: savedTodayAdjustment.durationMinutes }
      : scheduledTodaySession;
  const selectedSession = planSessions[selectedSessionIndex] ?? featuredSession;
  const shownSession =
    sessionDate === todayKey && savedTodayAdjustment?.sessionId === selectedSession.id
      ? { ...selectedSession, durationMinutes: savedTodayAdjustment.durationMinutes }
      : selectedSession;
  const sessionDone = workoutLogs.some((log) => log.workoutDate === sessionDate && (
    log.plannedSessionId ? log.plannedSessionId === shownSession.id : log.title === shownSession.title
  ));
  const planCategory = latestPlan?.category ?? category;
  const planDuration = latestPlan?.durationMinutes ?? durationMinutes;
  const planLevel = latestPlan?.level ?? level;
  const planFocus = latestPlan?.weeklyFocus ?? weeklyFocus;
  const loggedWorkouts = [
    ...workoutLogs.map((workout) => ({
      id: workout.id,
      plannedSessionId: workout.plannedSessionId,
      title: workout.title,
      workoutType: workout.workoutType,
      workoutDate: workout.workoutDate,
      durationMinutes: workout.durationMinutes,
    })),
    ...workouts.filter((remote) => !workoutLogs.some((log) => log.id === remote.id)).map((workout) => ({
      id: workout.id,
      title: workout.workout_type,
      workoutType: workout.workout_type,
      workoutDate: workout.workout_date,
      durationMinutes: workout.duration_minutes ?? 0,
    })),
  ];

  const workoutDefaults = useTrackerPreferences((state) => state.values.workouts);
  const openSetup = () => {
    if (!latestPlan && workoutDefaults) {
      setCategories(workoutDefaults.categories);
      setSelectedWeekdays(workoutDefaults.weekdays.length ? workoutDefaults.weekdays : distributeWeekdays(workoutDefaults.categories.length));
      setDurationMinutes(workoutDefaults.minutes);
      setWeeklyFocus(workoutDefaults.goal);
    }
    if (latestPlan) {
      setCategories(latestPlan.categories ?? [...new Set(planSessions.map((session) => session.category ?? latestPlan.category))]);
      setLevel(latestPlan.level);
      setDurationMinutes(latestPlan.durationMinutes ?? 40);
      setSelectedWeekdays(
        latestPlan.scheduledWeekdays?.length
          ? latestPlan.scheduledWeekdays
          : distributeWeekdays(planSessions.length),
      );
      setWeeklyFocus(latestPlan.weeklyFocus ?? 'momentum');
    }
    setShowDraft(false);
    setView('setup');
  };

  const openPlan = () => {
    if (planLoading) return;
    setPlanLoading('opening');
    requestAnimationFrame(() => setTimeout(() => {
      setView('plan');
      setPlanLoading(null);
    }, 0));
  };

  const buildPlan = () => {
    if (planLoading || !previewSessions.length || previewSessions.length !== selectedWeekdays.length) return;
    setPlanLoading('building');
    requestAnimationFrame(() => setTimeout(() => {
      try {
        createWorkoutPlan({
          category,
          categories,
          level,
          durationMinutes,
          scheduledWeekdays: selectedWeekdays,
          weeklyFocus,
        });
        setReplacements({});
        setSelectedSessionIndex(0);
        setShowDraft(false);
        setView('plan');
      } catch {
        Alert.alert('Could not build this week', 'Your settings are safe. Please try again.');
      } finally {
        setPlanLoading(null);
      }
    }, 0));
  };

  const changeWorkoutDay = (index: number, nextCategory: WorkoutPlan['category'], nextFocus: WorkoutFocus) => {
    if (!latestPlan || !planSessions[index]) return;
    const original = planSessions[index];
    if ((original.category ?? planCategory) === nextCategory &&
      (original.goalFocus ?? planFocus) === nextFocus) return;
    const replacement = buildWorkoutPlan({
      category: nextCategory,
      level: planLevel,
      durationMinutes: original.durationMinutes,
      daysPerWeek: 1,
      availableEquipment: nextCategory === 'calisthenics' ? [] : undefined,
      weeklyFocus: nextFocus,
      seed: `${latestPlan.id}:${index}:${nextCategory}:${nextFocus}`,
    })[0];
    if (replacement) replaceWorkoutDay(latestPlan.id, index, replacement);
  };

  const openWorkout = (index: number, date = todayKey) => {
    setSessionDate(date);
    const requested = date === todayKey && index === todaySessionIndex ? todaySession : planSessions[index];
    if (
      requested &&
      date === todayKey &&
      activeGuidedWorkout?.status === 'active' &&
      activeGuidedWorkout.session.id === requested.id
    ) {
      router.push('/health/workout');
      return;
    }
    setSelectedSessionIndex(index);
    setWorkoutOpen(true);
  };

  const openTodayAdjustment = () => {
    const session = todaySession ?? featuredSession;
    setAdjustDuration(savedTodayAdjustment?.durationMinutes ?? session.durationMinutes);
    setAdjustReason(savedTodayAdjustment?.reason ?? 'time');
    setAdjustIntensity(savedTodayAdjustment?.intensity ?? latestPlan?.intensity ?? 'lighter');
    setAdjustOpen(true);
  };

  const saveTodayAdjustment = (scope: 'day' | 'plan') => {
    if (!latestPlan || !todaySession) return;
    if (scope === 'day') {
      adjustWorkoutDay(todayKey, {
        planId: latestPlan.id,
        sessionId: todaySession.id,
        durationMinutes: adjustDuration,
        intensity: adjustIntensity,
        reason: adjustReason,
      });
    } else {
      adjustWorkoutPlan(latestPlan.id, {
        durationMinutes: adjustDuration,
        intensity: adjustIntensity,
        adjustmentReason: adjustReason,
      });
    }
    setAdjustOpen(false);
  };

  const toggleWeekday = (weekday: number) => {
    setSelectedWeekdays((current) => {
      if (current.includes(weekday)) {
        return current.filter((item) => item !== weekday);
      }
      return [...current, weekday].sort((left, right) => weekdayOrder(left) - weekdayOrder(right));
    });
  };

  const onReplaceExercise = (session: WorkoutSession, exercise: PlannedExercise) => {
    const key = `${session.id}:${exercise.id}`;
    const original = withoutAlternatives(exercise);
    const options = [original, ...exercise.alternatives];
    const current = replacements[key] ?? original;
    const currentIndex = options.findIndex((option) => option.id === current.id);
    const next = options[(currentIndex + 1) % options.length];
    setReplacements((currentReplacements) => {
      if (next.id === exercise.id) {
        const updated = { ...currentReplacements };
        delete updated[key];
        return updated;
      }
      return { ...currentReplacements, [key]: next };
    });
  };

  const onCompleteWorkout = (session: WorkoutSession, date = todayKey) => {
    if (date > todayKey || (latestPlan && date < latestPlan.weekOf)) return;
    completeWorkout({
      workoutDate: date,
      title: session.title,
      workoutType: session.category ?? planCategory,
      plannedSessionId: latestPlan?.id ? session.id : undefined,
      durationMinutes: session.durationMinutes,
      notes: session.exercises
        .map((exercise) => replacements[`${session.id}:${exercise.id}`]?.name ?? exercise.name)
        .join(', '),
    });
    setWorkoutOpen(false);
    setView('today');
    recordDecision({ domain: 'workouts', action: 'workout', outcome: 'completed', localDate: date });
  };

  const onStartWorkout = (session: WorkoutSession) => {
    const resolvedSession: WorkoutSession = {
      ...session,
      exercises: session.exercises.map((exercise) => {
        const replacement = replacements[`${session.id}:${exercise.id}`];
        return replacement ? { ...replacement, alternatives: exercise.alternatives } : exercise;
      }),
    };
    startGuidedWorkout({
      planId: latestPlan?.id,
      session: resolvedSession,
      category: session.category ?? planCategory,
    });
    recordDecision({ domain: 'workouts', action: 'workout', outcome: 'accepted', reason: `${session.durationMinutes} minutes · ${focusLabel(session.goalFocus ?? planFocus)}`, localDate: todayKey });
    setWorkoutOpen(false);
    router.push('/health/workout');
  };

  return (
    <>
      <ScrollView
        ref={scroll}
        style={styles.root}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
        showsVerticalScrollIndicator={false}
      >
        {view === 'today' ? (
          <WorkoutWeek today={todayKey} key={todayKey + (latestPlan?.id ?? '')}
            latestPlan={latestPlan}
            sessions={planSessions}
            schedule={schedule}
            featuredSession={featuredSession}
            todaySession={todaySession}
            activeWorkoutSessionId={
              activeGuidedWorkout?.status === 'active' ? activeGuidedWorkout.session.id : undefined
            }
            category={planCategory}
            latestMetric={latestMetric}
            loggedWorkouts={loggedWorkouts}
            isLoading={isLoading}
            onOpenSettings={() => router.push('/settings')}
            onOpenWorkout={openWorkout}
            onOpenPlan={openPlan}
            onOpenSetup={openSetup}
            replacements={replacements}
            onComplete={onCompleteWorkout}
            onHistory={(date) => router.push({
              pathname: '/history',
              params: { filter: 'workouts', date: date ?? todayKey,
                from: date ? undefined : loggedWorkouts.map((row) => row.workoutDate).sort()[0],
                to: date ? undefined : todayKey },
            })}
            onOpenLibrary={() => router.push('/health/library')}
            onAdjustToday={openTodayAdjustment}
            onConnect={() => setConnectOpen(true)}
          />
        ) : view === 'setup' && showDraft ? (
          <>
            <FlowHeader eyebrow="Workout plan" title="Preview workout plan" onBack={() => setShowDraft(false)} />
            {previewSessions.map((session, index) => (
              <Card key={session.id} style={styles.sectionTop}>
                <Text style={[type.labelMd, styles.secondaryText]}>{new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(datesForSchedule(selectedWeekdays)[index])}</Text>
                <Text style={[type.titleLg, styles.primaryText]}>{session.title}</Text>
                <Text style={[type.bodyMd, styles.secondaryText]}>{categoryLabel(session.category ?? category)} · {session.durationMinutes} min</Text>
              </Card>
            ))}
            <Text style={[type.bodyMd, styles.secondaryText, styles.fieldNote]}>
              {previewSessions.reduce((total, session) => total + session.durationMinutes, 0)} minutes this week
            </Text>
            <PrimaryButton label="Save workout plan" onPress={buildPlan} />
          </>
        ) : view === 'setup' ? (
          <PlanSetup
            categories={categories}
            level={level}
            durationMinutes={durationMinutes}
            selectedWeekdays={selectedWeekdays}
            weeklyFocus={weeklyFocus}
            onBack={() => setView('today')}
            onCategoryChange={(item) => setCategories((previous) =>
              previous.includes(item) ? previous.filter((value) => value !== item) : [...previous, item],
            )}
            onLevelChange={setLevel}
            onDurationChange={setDurationMinutes}
            onToggleWeekday={toggleWeekday}
            onFocusChange={setWeeklyFocus}
            onBuild={() => setShowDraft(true)}
          />
        ) : (
          <GeneratedPlan
            sessions={planSessions}
            schedule={schedule}
            category={planCategory}
            level={planLevel}
            durationMinutes={planDuration}
            weeklyFocus={planFocus}
            onBack={() => setView('today')}
            onAdjust={openSetup}
            onOpenWorkout={openWorkout}
            onMoveDay={(fromWeekday, toWeekday) => latestPlan && rescheduleWorkoutDay(latestPlan.id, fromWeekday, toWeekday)}
            onChangeDay={changeWorkoutDay}
            onKeep={() => setView('today')}
          />
        )}
      </ScrollView>

      {planLoading ? (
        <View style={styles.planLoadingOverlay} accessibilityRole="progressbar" accessibilityLabel={planLoading === 'building' ? 'Building your week' : 'Opening your plan'}>
          <ActivityIndicator color={palette.primary} size="large" />
          <Text style={[type.titleMd, styles.primaryText]}>{planLoading === 'building' ? 'Building your week' : 'Opening your plan'}</Text>
        </View>
      ) : null}

      <ActionSheet
        visible={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Adjust today’s workout"
      >
        <ChoiceGroup
          label="Reason"
          value={adjustReason}
          options={adjustmentReasons}
          onChange={setAdjustReason}
        />
        <View style={styles.adjustSection}>
          <SectionLabel>Time available</SectionLabel>
          <View style={styles.segmentedRow}>
            {adjustmentDurations.map((item) => (
              <Segment
                key={item}
                label={`${item} min`}
                selected={adjustDuration === item}
                onPress={() => setAdjustDuration(item)}
              />
            ))}
          </View>
        </View>
        <ChoiceGroup
          label="Effort"
          value={adjustIntensity}
          options={[
            { value: 'lighter', label: 'Lighter' },
            { value: 'standard', label: 'As planned' },
            { value: 'harder', label: 'Push more' },
          ]}
          onChange={setAdjustIntensity}
        />
        <PrimaryButton label="Apply to today" onPress={() => saveTodayAdjustment('day')} />
        <SecondaryButton label="Use for this plan" onPress={() => saveTodayAdjustment('plan')} />
      </ActionSheet>

      <ActionSheet
        visible={connectOpen}
        onClose={() => setConnectOpen(false)}
        title="Device health data"
      >
        <Text style={[type.bodyMd, styles.secondaryText]}>
          {Platform.OS === 'web'
            ? 'Apple Health and Health Connect require native mobile apps.'
            : `${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'} sync is unavailable in this build.`}
        </Text>
      </ActionSheet>

      <ActionSheet
        visible={workoutOpen}
        onClose={() => setWorkoutOpen(false)}
        eyebrow={`${shownSession.durationMinutes} minutes / ${categoryLabel(shownSession.category ?? planCategory)}`}
        title={shownSession.title}
      >
        <ExerciseVisual
          visualId={shownSession.exercises[0]?.visualId ?? 'home_pushup'}
          style={styles.sheetHeroImage}
        />
        <View style={styles.warmupSection}>
          <SectionLabel>Warm-up exercises</SectionLabel>
          {warmupExercisesForSession(shownSession).map((warmup) => (
            <Card key={warmup.title} variant="recessed" padding="sm">
              <View style={styles.warmupRow}>
                <View style={styles.generatedCopy}>
                  <Text style={[type.titleMd, styles.primaryText]}>{warmup.title}</Text>
                  <Text style={[type.bodySm, styles.secondaryText]}>{warmup.cue}</Text>
                </View>
                <Text style={[type.labelSm, styles.accentText]}>{formatClock(warmup.durationSeconds)}</Text>
              </View>
            </Card>
          ))}
        </View>
        <View style={styles.exerciseList}>
          {shownSession.exercises.map((exercise) => (
            <ExerciseRow
              key={exercise.id}
              exercise={exercise}
              replacement={replacements[`${shownSession.id}:${exercise.id}`]}
              onReplace={() => onReplaceExercise(shownSession, exercise)}
            />
          ))}
        </View>
        <Card variant="recessed">
          <SectionLabel>How this week grows</SectionLabel>
          <Text style={[type.bodyMd, styles.primaryText, styles.copyTop]}>
            {shownSession.progression}
          </Text>
          <Text style={[type.bodySm, styles.secondaryText, styles.copyTop]}>
            {shownSession.cooldown}
          </Text>
        </Card>
        {!sessionDone && sessionDate === todayKey && <PrimaryButton label="Start workout" onPress={() => onStartWorkout(shownSession)} />}
        {!sessionDone && sessionDate <= todayKey && <SecondaryButton label="Mark complete" onPress={() => onCompleteWorkout(shownSession, sessionDate)} />}
      </ActionSheet>
    </>
  );
}

function WorkoutWeek({
  today,
  latestPlan,
  sessions,
  schedule,
  featuredSession,
  todaySession,
  activeWorkoutSessionId,
  category,
  latestMetric,
  loggedWorkouts,
  isLoading,
  onOpenSettings,
  onOpenWorkout,
  onOpenPlan,
  onOpenSetup,
  replacements,
  onComplete,
  onHistory,
  onOpenLibrary,
  onAdjustToday,
  onConnect,
}: {
  today: string;
  latestPlan?: WorkoutPlan;
  sessions: WorkoutSession[];
  schedule: number[];
  featuredSession: WorkoutSession;
  todaySession?: WorkoutSession;
  activeWorkoutSessionId?: string;
  category: WorkoutPlan['category'];
  latestMetric: ReturnType<typeof useHealthMetrics>['latestMetric'];
  loggedWorkouts: {
    id: string;
    plannedSessionId?: string;
    title: string;
    workoutType: string;
    workoutDate: string;
    durationMinutes: number;
  }[];
  isLoading: boolean;
  onOpenSettings: () => void;
  onOpenWorkout: (index: number, date?: string) => void;
  onOpenPlan: () => void;
  onOpenSetup: () => void;
  replacements: Record<string, PlannedExerciseAlternative>;
  onComplete: (session: WorkoutSession, date: string) => void;
  onHistory: (date?: string) => void;
  onOpenLibrary: () => void;
  onAdjustToday: () => void;
  onConnect: () => void;
}) {
  const [date, setDate] = useState(today);
  const [detail, setDetail] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [history, setHistory] = useState(false);
  const [exerciseId, setExerciseId] = useState<string>();
  const selected = new Date(date + 'T12:00:00');
  const dates = currentWeekDates(selected);
  const thisWeek = localDateKey(dates[0]) <= today && localDateKey(dates[6]) >= today;
  const planned = dates.flatMap((day) => {
    const index = schedule.indexOf(day.getDay());
    const key = localDateKey(day);
    const session = key === today ? todaySession : sessions[index];
    if (!session || !latestPlan || key < latestPlan.weekOf) return [];
    const done = loggedWorkouts.some((log) => log.workoutDate === key && (log.plannedSessionId ?
      log.plannedSessionId === session.id : log.title === session.title));
    return [{ key, day, index, session, done }];
  });
  const item = planned.find((row) => row.key === date);
  const later = planned.filter((row) => row.key > date);
  const session = item?.session;
  const exercise = session?.exercises.find((move) => move.id === exerciseId);
  const movement = session && exercise && (replacements[session.id + ':' + exercise.id] ?? exercise);
  const total = planned.reduce((sum, row) => sum + row.session.durationMinutes, 0);
  const changeDate = (key: string) => {
    setDate(key);
    setExpanded(false);
    if (!planned.some((row) => row.key === key)) setDetail(false);
  };
  const label = (day: Date) => localDateKey(day) === today ? 'Today' : day.toLocaleDateString(undefined, { weekday: 'long' });
  const meta = (workout: WorkoutSession) => categoryLabel(workout.category ?? category) + ' · ' + workout.durationMinutes + ' min';
  const sameMonth = dates[0].getMonth() === dates[6].getMonth();
  const monthName = (day: Date) => day.toLocaleDateString(undefined, { month: 'short' });
  const range = dates[0].getDate() + (sameMonth ? '' : ' ' + monthName(dates[0])) +
    '–' + dates[6].getDate() + ' ' + monthName(dates[6]);
  const edit = <Pressable accessibilityRole="button" style={[agenda.row, agenda.link]} onPress={onOpenPlan}>
    <Icon name="edit" size={18} /><Text style={[type.titleMd, agenda.ink]}>Edit plan</Text>
  </Pressable>;
  const showDetail = detail && item && session;
  const arrow = (step: number) => {
    const target = shiftDay(selected, step * 7);
    const disabled = !latestPlan || localDateKey(target) < latestPlan.weekOf;
    return <Pressable accessibilityRole="button" accessibilityLabel={step < 0 ? 'Previous workout week' : 'Next workout week'}
      disabled={disabled} style={[agenda.arrow, step > 0 && agenda.forward, disabled && agenda.dim]}
      onPress={() => { setDate(localDateKey(target)); setExpanded(false); }}>
      <Icon name="chevron" size={20} />
    </Pressable>;
  };
  return (
    <>
      <TrackerTitle title="Workouts" />
      {item && session && movement && <ActionSheet visible title={movement.name} eyebrow={movement.prescription} onClose={() => setExerciseId(undefined)}>
        <WorkoutArt visualId={movement.visualId} style={agenda.exercisePhoto} />
        <Instruction label="Set up" copy={movement.instructions.setup} />
        <Instruction label="Move" copy={movement.instructions.movement} />
        <Instruction label="Breathing" copy={movement.instructions.breathing} />
        <Instruction label="Finish" copy={movement.instructions.completion} />
        <SecondaryButton label="Full session and swaps" onPress={() => {
          setExerciseId(undefined);
          onOpenWorkout(item.index, date);
        }} />
      </ActionSheet>}
      {!latestPlan ? <Pressable accessibilityRole="button" style={[agenda.hero, agenda.gap]} onPress={onOpenSetup}>
        <WorkoutArt workout={featuredSession} visualId={featuredSession.exercises[0]?.visualId ?? 'home_pushup'} style={agenda.photo} />
        <View style={agenda.copy}>
          <Text style={[type.headlineMd, agenda.ink]}>Plan your first week</Text>
          <Text style={[type.bodyMd, styles.secondaryText]}>Choose your days and training style.</Text>
          <Text style={[type.titleMd, agenda.ink, styles.copyTop]}>Get started ›</Text>
        </View>
      </Pressable> : <>
        <View style={[agenda.row, agenda.nav]}>
          {showDetail ? arrow(-1) : <Text style={[type.titleMd, agenda.ink]}>{thisWeek ? 'This week' : 'Week'}</Text>}
          {showDetail ? <Text style={[type.titleLg, agenda.ink, agenda.fill, agenda.centerText]}>{range}</Text> :
            <Pressable accessibilityRole="button" accessibilityLabel={thisWeek ? 'Next workout week' : 'Return to this week'}
              style={[agenda.row, agenda.center]} onPress={() => changeDate(thisWeek ? localDateKey(shiftDay(selected, 7)) : today)}>
              <Icon name="calendar" size={17} />
              <Text style={[type.titleMd, agenda.ink, agenda.centerText]}>{range}</Text>
            </Pressable>}
          {showDetail ? arrow(1) : <View style={agenda.pill}>{edit}</View>}
        </View>
        <WeekDateStrip date={date} onChange={changeDate} />
        {showDetail ? <>
          <View style={[agenda.row, agenda.band, agenda.gap]}>
            <Icon name="gym" size={28} />
            <Text style={[type.bodyMd, agenda.total, agenda.ink]}>Total <Text style={type.titleMd}>{total} min</Text></Text>
            {edit}
          </View>
          <View style={agenda.heading}>
            <Pressable accessibilityRole="button" style={agenda.row} onPress={() => setDetail(false)}>
              <Icon name="back" size={17} /><Text style={[type.titleMd, agenda.ink]}>Week overview</Text>
            </Pressable>
            <Text accessibilityRole="header" style={[type.displaySm, agenda.ink]}>{session.title}</Text>
            <Text style={[type.bodyLg, agenda.ink]}>{label(selected)} · {workoutTime}</Text>
            <Text style={[type.bodyLg, styles.secondaryText]}>{meta(session)}</Text>
          </View>
          {session.exercises.slice(0, expanded ? undefined : 3).map((exercise) => {
            const preview = replacements[session.id + ':' + exercise.id] ?? exercise;
            return <Pressable accessibilityRole="button" key={exercise.id} style={[agenda.row, agenda.listItem]}
              onPress={() => setExerciseId(exercise.id)}>
              <WorkoutArt visualId={preview.visualId} style={agenda.exercise} />
              <View style={agenda.fill}>
                <Text style={[type.titleLg, agenda.ink]}>{preview.name}</Text>
                <Text style={[type.bodyMd, styles.secondaryText]}>{preview.prescription}</Text>
              </View>
              <ForwardIcon color={palette.primary} />
            </Pressable>;
          })}
          {session.exercises.length > 3 && <TextButton label={expanded ? 'Show fewer exercises' : 'See all ' + session.exercises.length + ' exercises'} onPress={() => setExpanded(!expanded)} />}
        </> : item && session ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'View session · ' + session.title}
            style={[agenda.hero, agenda.gap]} onPress={() => setDetail(true)}>
            <WorkoutArt workout={session} visualId={session.exercises[0]?.visualId ?? 'home_pushup'} style={agenda.photo} />
            <View style={agenda.copy}>
              <Text style={[type.bodyMd, agenda.ink]}>{label(selected)} · {workoutTime}</Text>
              <Text style={[type.headlineLg, agenda.ink]}>{session.title}</Text>
              <Text style={[type.bodyMd, agenda.ink]}>{meta(session)}</Text>
              <Text style={[type.bodyMd, agenda.ink]}>{session.exercises.length} exercises</Text>
              <Text style={[type.titleMd, agenda.ink, styles.copyTop]}>View session ›</Text>
            </View>
          </Pressable>
        ) : <View style={[agenda.band, agenda.gap]}>
          <Text style={[type.headlineSm, agenda.ink]}>Rest day</Text>
          <Text style={[type.bodyMd, styles.secondaryText]}>{label(selected)} · No workout scheduled</Text>
        </View>}
        {item && session && <View style={agenda.gap}>
          {item.done ? <SecondaryButton label="Workout completed · View record" onPress={() => onHistory(date)} />
            : date <= today ? <Pressable style={[agenda.row, agenda.done]} accessibilityRole="button"
              onPress={() => onComplete(session, date)}>
              <View style={agenda.check}><Icon name="check" size={16} /></View>
              <Text style={[type.titleLg, agenda.ink]}>Mark workout done</Text>
            </Pressable> : null}
          {showDetail && !item.done && date === today ?
            <SecondaryButton label={activeWorkoutSessionId === session.id ? 'Resume workout' : 'Start workout'} onPress={() => onOpenWorkout(item.index, date)} />
            : null}
        </View>}
        {!showDetail && later.length > 0 && <View style={agenda.gap}>
          <Text accessibilityRole="header" style={[type.headlineMd, agenda.ink]}>{thisWeek ? 'Later this week' : 'Later in the week'}</Text>
          {later.map((row) => <Pressable key={row.key} accessibilityRole="button" style={[agenda.row, agenda.listItem]}
            onPress={() => { changeDate(row.key); setDetail(true); }}>
            <View style={agenda.stamp}>
              <Text style={[type.bodyMd, agenda.ink]}>{shortWeekday(row.day)}</Text>
              <Text style={[type.titleLg, agenda.ink]}>{row.day.getDate()}</Text>
            </View>
            <WorkoutArt workout={row.session} visualId={row.session.exercises[0]?.visualId ?? 'home_pushup'} style={agenda.thumb} />
            <View style={agenda.fill}>
              <Text style={[type.titleLg, agenda.ink]}>{row.session.title}</Text>
              <Text style={[type.bodyMd, styles.secondaryText]}>{meta(row.session)}</Text>
            </View>
            <ForwardIcon color={palette.primary} />
          </Pressable>)}
        </View>}
      </>}
      {!showDetail && <>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: history }} style={[agenda.row, agenda.band, agenda.gap]} onPress={() => setHistory(!history)}>
          <Icon name="clock" size={22} />
          <Text style={[type.titleMd, agenda.ink]}>Workout history</Text><ForwardIcon color={palette.primary} />
        </Pressable>
        {latestPlan && <Text style={[type.bodyLg, agenda.ink, styles.copyTop]}>Total <Text style={type.titleLg}>{total} min</Text></Text>}
        {history && <>
          <TextButton label="View all records" onPress={() => onHistory()} />
        {isLoading ? (
          <ActivityIndicator color={palette.primary} style={styles.loading} />
        ) : loggedWorkouts.length ? (
          <View style={styles.historyList}>
            {loggedWorkouts.slice(0, 4).map((workout) => (
              <Card key={workout.id} variant="recessed">
                <View style={styles.dayRow}>
                  <View style={styles.dayLabelBlock}>
                    <Text style={[type.titleMd, styles.primaryText]}>{workout.title}</Text>
                    <Text style={[type.bodySm, styles.secondaryText]}>
                      {workout.workoutDate} / {workout.durationMinutes || '--'} min /{' '}
                      {formatLabel(workout.workoutType)}
                    </Text>
                  </View>
                  <Icon name="check" size={spacing.md} color={palette.tertiary} />
                </View>
              </Card>
            ))}
          </View>
        ) : (
          <Card variant="recessed" style={styles.copyTop}>
            <Text style={[type.bodyMd, styles.secondaryText]}>
              No workouts recorded yet.
            </Text>
          </Card>
        )}
        </>}
        <View style={[agenda.row, agenda.nav]}>
          <TextButton label="Movement library" onPress={onOpenLibrary} />
          <TextButton label="Settings" onPress={onOpenSettings} />
        </View>
        {item && date === today && !item.done && <TextButton label="Adjust duration and effort" onPress={onAdjustToday} />}
      <Card style={styles.sectionTop}>
        <View style={styles.sectionHeading}>
          <View>
            <Text style={[type.titleLg, styles.primaryText, styles.copyTop]}>
              Health data
            </Text>
          </View>
          <TextButton label="About sync" onPress={onConnect} />
        </View>
        <Text style={[type.bodySm, styles.secondaryText, styles.copyTop]}>
          {latestMetric
            ? `${formatNumber(latestMetric.steps)} steps / ${formatNumber(latestMetric.heart_rate_bpm)} bpm / ${formatSleep(latestMetric.sleep_minutes)} sleep`
            : 'No device data to show.'}
        </Text>
      </Card>

      </>}
    </>
  );
}

function PlanSetup({
  categories,
  level,
  durationMinutes,
  selectedWeekdays,
  weeklyFocus,
  onBack,
  onCategoryChange,
  onLevelChange,
  onDurationChange,
  onToggleWeekday,
  onFocusChange,
  onBuild,
}: {
  categories: WorkoutPlan['category'][];
  level: WorkoutPlan['level'];
  durationMinutes: number;
  selectedWeekdays: number[];
  weeklyFocus: WorkoutFocus;
  onBack: () => void;
  onCategoryChange: (category: WorkoutPlan['category']) => void;
  onLevelChange: (level: WorkoutPlan['level']) => void;
  onDurationChange: (duration: number) => void;
  onToggleWeekday: (weekday: number) => void;
  onFocusChange: (focus: WorkoutFocus) => void;
  onBuild: () => void;
}) {
  const weekDates = currentWeekDates();
  const choices = [
    { value: 'calisthenics', label: 'Home', detail: 'Bodyweight', icon: 'home' },
    { value: 'gym', label: 'Gym', detail: 'Machines and weights', icon: 'gym' },
    { value: 'cardio', label: 'Cardio', detail: 'Walk or run', icon: 'pulse' },
    { value: 'cycling', label: 'Cycling', detail: 'Indoor or outdoor', icon: 'bike' },
    { value: 'yoga', label: 'Yoga', detail: 'Stretch and restore', icon: 'yoga' },
  ] as const;
  const canPreview = categories.length > 0 && selectedWeekdays.length >= categories.length;
  return (
    <>
      <FlowHeader eyebrow="Plan setup / 1 of 2" title="How do you like to train?" onBack={onBack} />
      <View style={styles.setupSelect}>
        <SelectField label="Main goal" value={weeklyFocus} options={focuses} onChange={onFocusChange} />
      </View>

      <SetupField number="01" title="Workout types">
        <View style={styles.locationGrid}>
          {choices.map(({ value, ...item }) => (
            <LocationChoice key={value} {...item} selected={categories.includes(value)}
              onPress={() => onCategoryChange(value)} />
          ))}
        </View>
      </SetupField>

      <View style={styles.setupSelect}>
        <SelectField label="Starting level" value={level}
          options={levels.map((value) => ({ value, label: levelLabel(value) }))} onChange={onLevelChange} />
      </View>

      <SetupField
        number="02"
        title="This week’s days"
        detail={`${selectedWeekdays.length} selected`}
      >
        <View style={styles.dayPicker}>
          {weekDates.map((date) => {
            const weekday = date.getDay();
            const selected = selectedWeekdays.includes(weekday);
            return (
              <Pressable
                key={date.toISOString()}
                onPress={() => onToggleWeekday(weekday)}
                style={[styles.dayChoice, selected && styles.selectedChoice]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[type.labelSm, selected ? styles.selectedText : styles.secondaryText]}>
                  {narrowWeekday(date)}
                </Text>
                <Text style={[type.titleMd, selected ? styles.selectedText : styles.primaryText]}>
                  {date.getDate()}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[type.bodySm, styles.secondaryText, styles.fieldNote]}>
          {!selectedWeekdays.length ? 'Choose days for this week. You can change them before your next plan.' :
            selectedWeekdays.length < categories.length ? 'Choose one day per workout type.' : 'Extra days repeat your selected types in order.'}
        </Text>
      </SetupField>

      <View style={styles.setupSelect}>
        <SelectField label="Time per session" value={durationMinutes}
          options={[...new Set([...durations, durationMinutes, 15, 25, 40, 60])].sort((a,b) => a - b)
            .map((value) => ({ value, label: value + ' min' }))} onChange={onDurationChange} />
      </View>

      <Card variant="featured" style={styles.sectionTop}>
        <View style={styles.setupSummary}>
          <View style={styles.headerCopy}>
            <SectionLabel>Your shape</SectionLabel>
            <Text style={[type.titleLg, styles.primaryText, styles.copyTop]}>
              {categories.map(categoryLabel).join(', ') || 'Choose a workout type'} · {levelLabel(level)} · {selectedWeekdays.length} days
            </Text>
            <Text style={[type.bodySm, styles.secondaryText, styles.copyTop]}>
              {durationMinutes} minutes with {focusLabel(weeklyFocus).toLowerCase()} as the lead.
            </Text>
          </View>
          <View style={styles.totalBlock}>
            <Text style={[type.displaySm, styles.primaryText]}>
              {selectedWeekdays.length * durationMinutes}
            </Text>
            <Text style={[type.labelSm, styles.secondaryText]}>min / week</Text>
          </View>
        </View>
      </Card>
      {canPreview
        ? <PrimaryButton label="Preview workout plan" onPress={onBuild} />
        : <Text style={[type.bodyMd, styles.secondaryText]}>Select a workout type and enough days to preview the week.</Text>}
    </>
  );
}

function GeneratedPlan({
  sessions,
  schedule,
  category,
  level,
  durationMinutes,
  weeklyFocus,
  onBack,
  onAdjust,
  onOpenWorkout,
  onMoveDay,
  onChangeDay,
  onKeep,
}: {
  sessions: WorkoutSession[];
  schedule: number[];
  category: WorkoutPlan['category'];
  level: WorkoutPlan['level'];
  durationMinutes: number;
  weeklyFocus: WorkoutFocus;
  onBack: () => void;
  onAdjust: () => void;
  onOpenWorkout: (index: number) => void;
  onMoveDay: (fromWeekday: number, toWeekday: number) => void;
  onChangeDay: (index: number, category: WorkoutPlan['category'], focus: WorkoutFocus) => void;
  onKeep: () => void;
}) {
  const dates = datesForSchedule(schedule);
  const sessionCategories = [...new Set(sessions.map((session) => session.category ?? category))];
  const currentWeek = currentWeekDates();
  const moveDates = dates[0] && dates[0] > currentWeek[6]
    ? currentWeek.map((date) => { const next = new Date(date); next.setDate(date.getDate() + 7); return next; })
    : currentWeek;
  const [moveIndex, setMoveIndex] = useState<number | null>(null);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [dayCategory, setDayCategory] = useState<WorkoutPlan['category']>(category);
  const [dayFocus, setDayFocus] = useState<WorkoutFocus>(weeklyFocus);
  const openDayEdit = (index: number) => {
    setDayCategory(sessions[index]?.category ?? category);
    setDayFocus(sessions[index]?.goalFocus ?? weeklyFocus);
    setEditIndex(index);
  };
  return (
    <>
      <FlowHeader eyebrow="Your training brief" title="Your week, built." onBack={onBack} />
      <View style={styles.planMeta}>
        {[
          sessionCategories.length === 1 ? categoryLabel(sessionCategories[0]) : 'Mixed sessions',
          levelLabel(level),
          `${sessions.length} days`,
          `${durationMinutes} min`,
        ].map((item) => (
          <View key={item} style={styles.metaPill}>
            <Text style={[type.labelSm, styles.primaryText]}>{item}</Text>
          </View>
        ))}
      </View>

      <Card variant="featured" style={styles.sectionTop}>
        <View style={styles.sectionHeading}>
          <View style={styles.headerCopy}>
            <SectionLabel>The shape</SectionLabel>
            <Text style={[type.headlineMd, styles.primaryText, styles.copyTop]}>
              {planLeadTitle(weeklyFocus)}
            </Text>
          </View>
          <TextButton label="Rebuild whole week" onPress={onAdjust} />
        </View>
        <Text style={[type.bodyMd, styles.secondaryText, styles.copyTop]}>
          {planLeadCopy(weeklyFocus, sessions)}
        </Text>
      </Card>

      <View style={styles.generatedWeek}>
        {sessions.map((session, index) => (
          <View key={session.id} style={styles.generatedDay}>
            <Pressable onPress={() => onOpenWorkout(index)} accessibilityRole="button">
              <Card variant={index === 0 ? 'featured' : 'default'} padding="sm">
              <View style={styles.generatedRow}>
                <View style={styles.dateBlock}>
                  <Text style={[type.labelSm, styles.secondaryText]}>
                    {shortWeekday(dates[index])}
                  </Text>
                  <Text style={[type.headlineMd, styles.primaryText]}>
                    {dates[index]?.getDate() ?? index + 1}
                  </Text>
                </View>
                <ExerciseVisual
                  visualId={session.exercises[0]?.visualId ?? 'home_pushup'}
                  style={styles.planThumbnail}
                />
                <View style={styles.generatedCopy}>
                  <SectionLabel>{index === 0 ? 'Day 1' : `Day ${index + 1}`}</SectionLabel>
                  <Text style={[type.titleLg, styles.primaryText]}>{session.title}</Text>
                  <Text style={[type.bodySm, styles.secondaryText]}>
                    {categoryLabel(session.category ?? category)} · {focusLabel(session.goalFocus ?? weeklyFocus)} · {session.durationMinutes} min
                  </Text>
                </View>
                <ForwardIcon color={palette.primary} />
              </View>
              </Card>
            </Pressable>
            <View style={styles.generatedActions}>
              <TextButton label="Edit day" accessibilityLabel={`Edit ${shortWeekday(dates[index])} workout`} onPress={() => openDayEdit(index)} />
              <TextButton label="Move" accessibilityLabel={`Move ${shortWeekday(dates[index])} workout`} onPress={() => setMoveIndex(index)} />
            </View>
          </View>
        ))}
      </View>

      <Card variant="recessed" style={styles.sectionTop}>
        <SectionLabel>How the week grows</SectionLabel>
        <Text style={[type.titleLg, styles.primaryText, styles.copyTop]}>Earn the next step.</Text>
        <Text style={[type.bodyMd, styles.secondaryText, styles.copyTop]}>
          {sessions[0]?.progression}
        </Text>
      </Card>
      <PrimaryButton label="Keep this plan" onPress={onKeep} />
      <ActionSheet visible={editIndex !== null} onClose={() => setEditIndex(null)} eyebrow="Edit day" title={editIndex === null ? 'Choose this day' : `Change ${shortWeekday(dates[editIndex])}`}>
        <ChoiceGroup label="Workout" value={dayCategory} options={dayCategories} onChange={setDayCategory} />
        <ChoiceGroup label="Focus" value={dayFocus} options={focuses} onChange={setDayFocus} />
        <Text style={[type.bodySm, styles.secondaryText]}>Only this day changes. The rest of your week stays as planned.</Text>
        <PrimaryButton label="Save this day" onPress={() => { if (editIndex !== null) onChangeDay(editIndex, dayCategory, dayFocus); setEditIndex(null); }} />
      </ActionSheet>
      <ActionSheet visible={moveIndex !== null} onClose={() => setMoveIndex(null)} eyebrow="Move workout" title="Choose a day">
        {moveDates.map((date) => {
          const targetWeekday = date.getDay();
          const currentDay = moveIndex !== null && schedule[moveIndex] === targetWeekday;
          const occupiedIndex = schedule.indexOf(targetWeekday);
          return (
          <Pressable key={date.toISOString()} disabled={currentDay} onPress={() => { if (moveIndex !== null) onMoveDay(schedule[moveIndex], targetWeekday); setMoveIndex(null); }} style={[styles.moveDayOption, currentDay && styles.disabledOption]} accessibilityRole="button" accessibilityLabel={`${currentDay ? 'Current day' : occupiedIndex >= 0 ? 'Swap with' : 'Move to'} ${formatLongDate(date)}`}>
            <Text style={[type.titleMd, styles.primaryText]}>{formatLongDate(date)}</Text>
            <Text style={[type.labelSm, styles.secondaryText]}>{currentDay ? 'Current day' : occupiedIndex >= 0 ? `Swap with ${sessions[occupiedIndex]?.title}` : 'Move here · rest day'}</Text>
          </Pressable>
          );
        })}
      </ActionSheet>
    </>
  );
}

function FlowHeader({
  eyebrow,
  title,
  onBack,
}: {
  eyebrow: string;
  title: string;
  onBack: () => void;
}) {
  return (
    <View style={styles.flowHeader}>
      <Pressable
        onPress={onBack}
        style={styles.backButton}
        accessibilityRole="button"
        accessibilityLabel="Back to Movement"
      >
        <Icon name="back" size={spacing.lg} color={palette.onSurface} />
      </Pressable>
      <View style={styles.headerCopy}>
        <SectionLabel>{eyebrow}</SectionLabel>
        <Text style={[type.displayMd, styles.primaryText, styles.copyTop]}>{title}</Text>
      </View>
    </View>
  );
}

function SetupField({
  number,
  title,
  detail,
  children,
}: {
  number: string;
  title: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.setupField}>
      <View style={styles.fieldHeader}>
        <View style={styles.fieldTitle}>
          <View style={styles.numberBadge}>
            <Text style={[type.labelSm, styles.accentText]}>{number}</Text>
          </View>
          <Text style={[type.titleLg, styles.primaryText]}>{title}</Text>
        </View>
        {detail ? <Text style={[type.labelSm, styles.secondaryText]}>{detail}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function LocationChoice({
  label,
  detail,
  icon,
  selected,
  onPress,
}: {
  label: string;
  detail: string;
  icon: 'home' | 'gym' | 'pulse' | 'bike' | 'yoga';
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.locationChoice, selected && styles.chosenLocation]}
      accessibilityRole="button" accessibilityLabel={label + ' ' + detail} accessibilityState={{ selected }}>
      <View style={styles.corner}>
        <View style={[styles.tick, selected && styles.selectedChoice]}>
          {selected && <Icon name="check" size={14} color={palette.onPrimary} />}
        </View>
      </View>
      <Icon name={icon} size={26} />
      <Text style={[type.titleMd, styles.primaryText, { fontSize: 13, letterSpacing: -0.4 }]}>{label}</Text>
    </Pressable>
  );
}

function Segment({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.segment, selected && styles.selectedChoice]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[type.labelMd, selected ? styles.selectedText : styles.primaryText]}>
        {label}
      </Text>
    </Pressable>
  );
}

function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <Text style={[type.titleLg, styles.heroActionText]}>{label}</Text>
      <ForwardIcon color={palette.onAction} />
    </Pressable>
  );
}

function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.secondaryButton} accessibilityRole="button">
      <Text style={[type.labelMd, styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

function ForwardIcon({ color }: { color: string }) {
  return <Text style={[type.headlineMd, { color }]}>→</Text>;
}

function TextButton({
  label,
  onPress,
  centered = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  centered?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.textButton, centered && styles.centeredButton]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Text style={[type.labelMd, styles.accentText]}>{label}</Text>
    </Pressable>
  );
}

function ExerciseRow({
  exercise,
  replacement,
  onReplace,
}: {
  exercise: PlannedExercise;
  replacement?: PlannedExerciseAlternative;
  onReplace: () => void;
}) {
  const shown = replacement ?? exercise;
  return (
    <View style={styles.exerciseRow}>
      <ExerciseVisual visualId={shown.visualId} style={styles.exerciseImage} />
      <View style={styles.generatedCopy}>
        <Text style={[type.titleMd, styles.primaryText]}>{shown.name}</Text>
        <Text style={[type.labelSm, styles.accentText, styles.copyTop]}>{shown.prescription}</Text>
        <View style={styles.instructionList}>
          <Instruction label="Set up" copy={shown.instructions.setup} />
          <Instruction label="Move" copy={shown.instructions.movement} />
        </View>
      </View>
      <Pressable
        onPress={onReplace}
        style={styles.swapButton}
        accessibilityRole="button"
        accessibilityLabel={`Swap ${shown.name}`}
      >
        <Icon name="swap" size={spacing.md} color={palette.primary} />
        <Text style={[type.labelSm, styles.accentText]}>Swap</Text>
      </Pressable>
    </View>
  );
}

function Instruction({ label, copy }: { label: string; copy: string }) {
  return (
    <View style={styles.instructionRow}>
      <Text style={[type.bodySm, styles.secondaryText, styles.instructionCopy]}>
        <Text style={[type.labelSm, styles.primaryText]}>{label}: </Text>
        {copy}
      </Text>
    </View>
  );
}

function formatLongDate(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

function formatNumber(value: number | null) {
  return value == null ? '--' : Intl.NumberFormat().format(value);
}

function formatSleep(value: number | null) {
  if (value == null) return '--';
  return `${Math.floor(value / 60)}h ${value % 60}m`;
}

function formatLabel(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function levelLabel(level: WorkoutPlan['level']) {
  if (level === 'beginner') return 'New';
  if (level === 'advanced') return 'Experienced';
  return 'Steady';
}

function categoryLabel(category: WorkoutPlan['category']) {
  if (category === 'calisthenics') return 'Home';
  if (category === 'cardio') return 'Run';
  if (category === 'cycling') return 'Cycle';
  if (category === 'yoga') return 'Yoga';
  return 'Gym';
}

function focusLabel(focus: WorkoutFocus) {
  return focuses.find((item) => item.value === focus)?.label ?? 'Keep momentum';
}

function planLeadTitle(focus: WorkoutFocus) {
  if (focus === 'strength') return 'Strength, then room to recover.';
  if (focus === 'mobility') return 'Control first, strength through range.';
  if (focus === 'energy' || focus === 'endurance') return 'Build endurance at a steady pace.';
  return 'A repeatable week that can bend.';
}

function planLeadCopy(focus: WorkoutFocus, sessions: WorkoutSession[]) {
  const first = sessions[0]?.title ?? 'Your first session';
  const last = sessions.at(-1)?.title ?? 'a steady close';
  if (focus === 'strength')
    return `${first} leads the week. The plan balances it before ${last.toLowerCase()}.`;
  if (focus === 'mobility')
    return `${first} opens the week with control. Each later session keeps useful range in the plan.`;
  if (focus === 'energy')
    return `${first} starts at a repeatable pace. Harder work is spaced so recovery can keep up.`;
  return `${first} starts the rhythm. The remaining days stay achievable even when the week moves.`;
}

function withoutAlternatives(exercise: PlannedExercise): PlannedExerciseAlternative {
  const { alternatives: _alternatives, ...details } = exercise;
  return details;
}

function hasCurrentWorkoutSessions(
  sessions: WorkoutSession[] | undefined,
): sessions is WorkoutSession[] {
  return Boolean(
    sessions?.length &&
    sessions.every((session) =>
      Boolean(session.warmups?.length) && session.warmups!.every((warmup) =>
        typeof warmup.title === 'string' && typeof warmup.setup === 'string' && typeof warmup.movement === 'string'
      ) && session.exercises.every(
        (exercise) =>
          typeof exercise.visualId === 'string' &&
          hasExerciseInstructions(exercise) &&
          exercise.alternatives.every(
            (alternative) =>
              typeof alternative === 'object' &&
              typeof alternative.visualId === 'string' &&
              hasExerciseInstructions(alternative),
          ),
      ),
    ),
  );
}

function hasExerciseInstructions(exercise: PlannedExerciseAlternative) {
  return Boolean(
    exercise.instructions &&
    typeof exercise.instructions.setup === 'string' &&
    typeof exercise.instructions.movement === 'string' &&
    typeof exercise.instructions.breathing === 'string' &&
    typeof exercise.instructions.completion === 'string',
  );
}

function normalizeWorkoutVisuals(sessions: WorkoutSession[]) {
  return sessions.map((session) => ({
    ...session,
    exercises: session.exercises.map((exercise) => ({
      ...exercise,
      visualId: exercise.id.startsWith('yoga_') ? exercise.id : exercise.visualId,
      alternatives: exercise.alternatives.map((alternative) => ({
        ...alternative,
        visualId: alternative.id.startsWith('yoga_') ? alternative.id : alternative.visualId,
      })),
    })),
  }));
}

function currentWeekDates(today = new Date()) {
  const monday = weekStart(today);
  return Array.from({ length: 7 }, (_, index) => shiftDay(monday, index));
}

function datesForSchedule(schedule: number[]) {
  const week = currentWeekDates();
  const moveToNextWeek = schedule.every(
    (weekday) => weekdayOrder(weekday) < weekdayOrder(new Date().getDay()),
  );
  return schedule.map((weekday) => {
    const date = new Date(week.find((item) => item.getDay() === weekday) ?? week[0]);
    if (moveToNextWeek) date.setDate(date.getDate() + 7);
    return date;
  });
}

function distributeWeekdays(count: number) {
  const patterns: Record<number, number[]> = {
    2: [2, 5],
    3: [1, 3, 5],
    4: [1, 2, 4, 6],
    5: [1, 2, 3, 5, 6],
    6: [1, 2, 3, 4, 5, 6],
  };
  return patterns[Math.min(6, Math.max(2, count))] ?? patterns[4];
}

function weekdayOrder(weekday: number) {
  return weekday === 0 ? 7 : weekday;
}

function findCurrentOrNextSession(schedule: number[], today: number) {
  const todayOrder = weekdayOrder(today);
  const next = schedule.findIndex((weekday) => weekdayOrder(weekday) >= todayOrder);
  return next >= 0 ? next : 0;
}

function narrowWeekday(date: Date) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'narrow' }).format(date);
}

function shortWeekday(date?: Date) {
  return date ? new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date) : 'Day';
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: spacing.md, paddingBottom: spacing['2xl'] },
  primaryText: { color: palette.onSurface },
  secondaryText: { color: palette.onSurfaceVariant },
  accentText: { color: palette.primary },
  selectedText: { color: palette.onPrimary },
  heroActionText: { color: palette.onAction },
  copyTop: { marginTop: spacing.xs },
  sectionTop: { marginTop: spacing.xl },
  adjustSection: { gap: spacing.sm },
  headerCopy: { flex: 1 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  dayLabelBlock: { flex: 1, gap: spacing.xs },
  secondaryButton: {
    minHeight: spacing['2xl'],
    marginTop: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHighest,
  },
  historyList: { gap: spacing.sm, marginTop: spacing.md },
  loading: { marginTop: spacing.lg },
  sheetHeroImage: {
    width: '100%',
    aspectRatio: 1.8,
    borderRadius: radii.lg,
    backgroundColor: palette.surfaceContainerHighest,
  },
  exerciseList: { gap: spacing.sm },
  warmupSection: { gap: spacing.sm },
  warmupRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  planLoadingOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 10, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  generatedActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.md },
  moveDayOption: { minHeight: 60, justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.md, backgroundColor: palette.surfaceContainerLow },
  disabledOption: { opacity: 0.45 },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: palette.surfaceContainerHigh,
  },
  exerciseImage: {
    width: spacing['3xl'],
    height: spacing['3xl'],
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerHighest,
  },
  generatedCopy: { flex: 1, gap: spacing.xs },
  instructionList: { gap: spacing.xs, marginTop: spacing.xs },
  instructionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  instructionCopy: { flex: 1 },
  swapButton: {
    minHeight: spacing['2xl'],
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: palette.surfaceContainerHighest,
  },
  primaryButton: {
    minHeight: spacing['2xl'],
    marginTop: spacing.md,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.action,
  },
  pressed: { opacity: 0.82 },
  textButton: {
    minHeight: spacing['2xl'],
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  centeredButton: { alignItems: 'center' },
  flowHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  backButton: {
    width: spacing['2xl'],
    height: spacing['2xl'],
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHigh,
  },
  setupField: { marginTop: spacing.xl, gap: spacing.md },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fieldTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  numberBadge: {
    width: spacing.xl,
    height: spacing.xl,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHigh,
  },
  setupSelect: { marginTop: 20, paddingVertical: 14, borderTopWidth: 1, borderColor: palette.outlineVariant },
  locationGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  locationChoice: { flexGrow: 1, flexBasis: 50, paddingVertical: 5, paddingHorizontal: 2, paddingBottom: 12, gap: 6, borderRadius: 12, borderWidth: 1, borderColor: palette.outlineVariant },
  chosenLocation: { backgroundColor: palette.surfaceContainer, borderColor: palette.surfaceContainer },
  corner: { alignItems: 'flex-end' },
  tick: { width: 18, height: 18, borderRadius: 5, borderWidth: 1, borderColor: palette.primary, justifyContent: 'center', alignItems: 'center' },
  selectedChoice: { backgroundColor: palette.primary },
  segmentedRow: { flexDirection: 'row', gap: spacing.sm },
  segment: {
    flex: 1,
    minHeight: spacing['2xl'],
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHigh,
  },
  dayPicker: { flexDirection: 'row', gap: spacing.xs },
  dayChoice: {
    flex: 1,
    minHeight: spacing['3xl'],
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: palette.surfaceContainerHigh,
  },
  fieldNote: { marginTop: spacing.xs },
  setupSummary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  totalBlock: { alignItems: 'flex-end' },
  planMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  metaPill: {
    minHeight: spacing.xl,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHigh,
  },
  generatedWeek: { gap: spacing.sm, marginTop: spacing.md },
  generatedDay: { gap: spacing.xs },
  generatedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dateBlock: { width: spacing['2xl'], alignItems: 'center', gap: spacing.xs },
  planThumbnail: {
    width: spacing['3xl'],
    height: spacing['3xl'],
    borderRadius: radii.md,
    backgroundColor: palette.surfaceContainerHighest,
  },
});

const agenda = StyleSheet.create({
  ink: { color: palette.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gap: { marginTop: 12 },
  nav: { minHeight: 44, justifyContent: 'space-between', gap: 4, marginVertical: 6 },
  center: { flex: 1, minHeight: 44, justifyContent: 'center', gap: 4 },
  centerText: { flexShrink: 1, textAlign: 'center' },
  arrow: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  forward: { transform: [{ rotate: '180deg' }] },
  dim: { opacity: .25 },
  link: { gap: 5, minHeight: 44, paddingHorizontal: 8 },
  pill: { borderRadius: radii.md, backgroundColor: palette.surfaceContainer },
  band: { paddingHorizontal: 11, paddingVertical: 6, minHeight: 48, borderRadius: radii.lg, backgroundColor: palette.surfaceContainer },
  total: { flex: 1, paddingLeft: 10, borderLeftWidth: 1, borderColor: palette.outlineVariant },
  heading: { marginVertical: 10, gap: 4 },
  fill: { flex: 1, gap: 3 },
  hero: { flexDirection: 'row-reverse', overflow: 'hidden', borderRadius: radii.lg, backgroundColor: palette.surfaceContainer, minHeight: 178 },
  photo: { width: '51%', borderRadius: radii.lg, transform: [{ skewX: '-7deg' }], marginRight: -12 },
  copy: { flex: 1, padding: 14, gap: 4, justifyContent: 'center' },
  done: { justifyContent: 'center', minHeight: 50, padding: 8, backgroundColor: palette.action, borderRadius: radii.lg },
  check: { borderRadius: 16, borderWidth: 2, borderColor: palette.primary, padding: 2 },
  listItem: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.outlineVariant, paddingVertical: 10, gap: 12 },
  exercisePhoto: { alignSelf: 'center', width: '75%', maxWidth: 360, aspectRatio: 1.46, borderRadius: radii.md },
  exercise: { width: '30%', aspectRatio: 1.45, borderRadius: radii.md },
  thumb: { width: '20%', aspectRatio: 1.08, borderRadius: radii.md },
  stamp: { minWidth: 48, alignItems: 'center', paddingRight: 8, borderRightWidth: 1, borderColor: palette.outlineVariant },
});
