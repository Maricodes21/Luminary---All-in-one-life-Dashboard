import { workoutForDate, type WorkoutOccurrence } from '@/lib/workoutPlanEditing';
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
  const { workouts, latestMetric } = useHealthMetrics();
  const workoutPlans = useProductionStore((state) => state.workoutPlans);
  const workoutLogs = useProductionStore((state) => state.workoutLogs);
  const createWorkoutPlan = useProductionStore((state) => state.createWorkoutPlan);
  const completeWorkout = useProductionStore((state) => state.completeWorkout);
  const adjustWorkoutDay = useProductionStore((state) => state.adjustWorkoutDay);
  const adjustWorkoutPlan = useProductionStore((state) => state.adjustWorkoutPlan);
  const rescheduleWorkoutDay = useProductionStore((state) => state.rescheduleWorkoutDay);
  const editWorkoutDate = useProductionStore((state) => state.editWorkoutDate);
  const [editingDay, setEditingDay] = useState(false);
  const recordDecision = useDecisionStore((state) => state.record);
  const startGuidedWorkout = useGuidedWorkoutStore((state) => state.startWorkout);
  const activeGuidedWorkout = useGuidedWorkoutStore((state) => state.active);
  const latestPlan = workoutPlans[0];
  const todayKey = localDateKey(useLocalClock());
  const savedTodayAdjustment = useProductionStore(
    (state) => state.workoutAdjustments?.[todayKey],
  );

  const [planDate, setPlanDate] = useState(todayKey);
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
    if (!workoutForDate(planSessions[index], latestPlan?.dayEdits?.[day])) return;
    setSessionDate(day);
    setSelectedSessionIndex(index);
    setEditingDay(false);
    setWorkoutOpen(true);
    router.setParams({ session: undefined, date: undefined });
  }, [requestedSession, requestedDate, todayKey, planSessions, latestPlan, router]);
  const weekday = new Date(todayKey + 'T12:00:00').getDay();
  const currentSessionIndex = findCurrentOrNextSession(schedule, weekday);
  const todaySessionIndex = schedule.indexOf(weekday);
  const featuredSession = planSessions[currentSessionIndex] ?? planSessions[0];
  const scheduledTodaySession = latestPlan && todayKey >= latestPlan.weekOf
    ? workoutForDate(planSessions[todaySessionIndex], latestPlan.dayEdits?.[todayKey])
    : undefined;
  const todaySession =
    scheduledTodaySession && savedTodayAdjustment?.sessionId === scheduledTodaySession.id
      ? { ...scheduledTodaySession, durationMinutes: savedTodayAdjustment.durationMinutes }
      : scheduledTodaySession;
  const originalSession = planSessions[selectedSessionIndex] ?? featuredSession;
  const selectedSession = workoutForDate(originalSession, latestPlan?.dayEdits?.[sessionDate]) ?? originalSession;
  const shownSession =
    sessionDate === todayKey && savedTodayAdjustment?.sessionId === selectedSession.id
      ? { ...selectedSession, durationMinutes: savedTodayAdjustment.durationMinutes }
      : selectedSession;
  const sessionDone = workoutLogs.some((log) => log.workoutDate === sessionDate && (
    log.plannedSessionId ? log.plannedSessionId === shownSession.id : log.title === shownSession.title
  ));
  const planCategory = latestPlan?.category ?? category;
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

  const openPlan = (date = todayKey) => {
    setPlanDate(date);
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
        setSelectedSessionIndex(0);
        setShowDraft(false);
        setPlanDate(todayKey);
        setView('plan');
      } catch {
        Alert.alert('Could not build this week', 'Your settings are safe. Please try again.');
      } finally {
        setPlanLoading(null);
      }
    }, 0));
  };

  const openDayEditor = (index: number, date: string) => {
    setSelectedSessionIndex(index);
    setSessionDate(date);
    setEditingDay(true);
    setWorkoutOpen(true);
  };

  const openWorkout = (index: number, date = todayKey) => {
    setEditingDay(false);
    setSessionDate(date);
    const requested = date === todayKey && index === todaySessionIndex ? todaySession
      : workoutForDate(planSessions[index], latestPlan?.dayEdits?.[date]);
    if (!requested) return;
    if (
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

  const onCompleteWorkout = (session: WorkoutSession, date = todayKey) => {
    if (date > todayKey || (latestPlan && date < latestPlan.weekOf)) return;
    completeWorkout({
      workoutDate: date,
      title: session.title,
      workoutType: session.category ?? planCategory,
      plannedSessionId: latestPlan?.id ? session.id : undefined,
      durationMinutes: session.durationMinutes,
      notes: session.exercises.map((exercise) => exercise.name).join(', '),
    });
    setWorkoutOpen(false);
    setView('today');
    recordDecision({ domain: 'workouts', action: 'workout', outcome: 'completed', localDate: date });
  };

  const onStartWorkout = (session: WorkoutSession) => {
    startGuidedWorkout({
      planId: latestPlan?.id,
      session,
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
            onOpenSettings={() => router.push('/settings')}
            onOpenWorkout={openWorkout}
            onOpenPlan={openPlan}
            onOpenSetup={openSetup}
            onEditDay={openDayEditor}
            onComplete={onCompleteWorkout}
            onHistory={(date) => router.push({ pathname: '/history', params: { filter: 'workouts', date } })}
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
                <Text style={[type.bodyMd, styles.secondaryText]}>{categoryLabel(session.category ?? category)}{' \u00b7 '}{session.durationMinutes} min</Text>
              </Card>
            ))}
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
            onBack={() => setView('today')}
            onAdjust={openSetup}
            onOpenWorkout={openWorkout}
            onMoveDay={(fromWeekday, toWeekday) => latestPlan && rescheduleWorkoutDay(latestPlan.id, fromWeekday, toWeekday)}
            onEditDay={openDayEditor}
            plan={latestPlan}
            date={planDate}
            logs={workoutLogs}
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

      {workoutOpen && <WorkoutDaySheet key={sessionDate + ':' + shownSession.id}
        date={sessionDate} session={selectedSession} duration={shownSession.durationMinutes}
        edit={editingDay} category={planCategory} level={planLevel} focus={planFocus}
        editable={!!latestPlan && sessionDate >= latestPlan.weekOf && !sessionDone && !(activeGuidedWorkout?.status === 'active' && activeGuidedWorkout.session.id === shownSession.id)}
        close={() => setWorkoutOpen(false)}
        save={(change) => {
          if (!latestPlan) return;
          editWorkoutDate(latestPlan.id, sessionDate, change);
          setWorkoutOpen(false);
        }}
        start={!sessionDone && sessionDate === todayKey ? () => activeGuidedWorkout?.status === 'active' && activeGuidedWorkout.session.id === shownSession.id
          ? router.push('/health/workout') : onStartWorkout(shownSession) : undefined}
        complete={!sessionDone && sessionDate <= todayKey ? () => onCompleteWorkout(shownSession, sessionDate) : undefined}
      />}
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
  onOpenSettings,
  onOpenWorkout,
  onOpenPlan,
  onOpenSetup,
  onEditDay,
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
  onOpenSettings: () => void;
  onOpenWorkout: (index: number, date?: string) => void;
  onOpenPlan: (date: string) => void;
  onOpenSetup: () => void;
  onEditDay: (index: number, date: string) => void;
  onComplete: (session: WorkoutSession, date: string) => void;
  onHistory: (date: string) => void;
  onOpenLibrary: () => void;
  onAdjustToday: () => void;
  onConnect: () => void;
}) {
  const [date, setDate] = useState(today);
  const selected = new Date(date + 'T12:00:00');
  const dates = currentWeekDates(selected);
  const thisWeek = localDateKey(dates[0]) <= today && localDateKey(dates[6]) >= today;
  const planned = dates.flatMap((day) => {
    const index = schedule.indexOf(day.getDay());
    const key = localDateKey(day);
    const session = key === today ? todaySession : workoutForDate(sessions[index], latestPlan?.dayEdits?.[key]);
    if (!session || !latestPlan || key < latestPlan.weekOf) return [];
    const done = loggedWorkouts.some((log) => log.workoutDate === key && (log.plannedSessionId ?
      log.plannedSessionId === session.id : log.title === session.title));
    return [{ key, day, index, session, done }];
  });
  const item = planned.find((row) => row.key === date);
  const later = planned.filter((row) => row.key > date);
  const session = item?.session;

  const label = (day: Date) => localDateKey(day) === today ? 'Today' : day.toLocaleDateString(undefined, { weekday: 'long' });
  const meta = (workout: WorkoutSession) => categoryLabel(workout.category ?? category) + ' · ' + workout.durationMinutes + ' min';
  const sameMonth = dates[0].getMonth() === dates[6].getMonth();
  const monthName = (day: Date) => day.toLocaleDateString(undefined, { month: 'short' });
  const range = dates[0].getDate() + (sameMonth ? '' : ' ' + monthName(dates[0])) +
    '–' + dates[6].getDate() + ' ' + monthName(dates[6]);
  const edit = <Pressable accessibilityRole="button" style={[agenda.row, agenda.link]} onPress={() => onOpenPlan(date)}>
    <Icon name="edit" size={18} /><Text style={[type.titleMd, agenda.ink]}>Edit plan</Text>
  </Pressable>;
  const arrow = (step: number) => {
    const target = shiftDay(selected, step * 7);
    const disabled = !latestPlan || localDateKey(shiftDay(dates[6], step * 7)) < latestPlan.weekOf;
    return <Pressable accessibilityRole="button" accessibilityLabel={step < 0 ? 'Previous workout week' : 'Next workout week'}
      disabled={disabled} style={[agenda.arrow, step > 0 && agenda.forward, disabled && agenda.dim]}
      onPress={() => setDate(localDateKey(target))}>
      <Icon name="chevron" size={20} />
    </Pressable>;
  };
  return (
    <>
      <TrackerTitle title="Workouts" />

      {!latestPlan ? <Pressable accessibilityRole="button" style={[agenda.hero, agenda.gap]} onPress={onOpenSetup}>
        <WorkoutArt workout={featuredSession} visualId={featuredSession.exercises[0]?.visualId ?? 'home_pushup'} style={agenda.photo} />
        <View style={agenda.copy}>
          <Text style={[type.headlineMd, agenda.ink]}>Plan your first week</Text>
          <Text style={[type.bodyMd, styles.secondaryText]}>Choose your days and training style.</Text>
          <Text style={[type.titleMd, agenda.ink, styles.copyTop]}>Get started ›</Text>
        </View>
      </Pressable> : <>
        <View style={[agenda.row, agenda.nav]}>
          {arrow(-1)}
          <Text style={[type.titleMd, agenda.ink, agenda.fill, agenda.centerText]}>{range}</Text>
          <View style={agenda.pill}>{edit}</View>
          {arrow(1)}
        </View>
        <WeekDateStrip date={date} onChange={setDate} />
        {item && session ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'View session · ' + session.title}
            style={[agenda.hero, agenda.gap]} onPress={() => onOpenWorkout(item.index, date)}>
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
        {!item && latestPlan?.dayEdits?.[date]?.status === 'skipped' &&
          <SecondaryButton label="View skipped workout in plan" onPress={() => onOpenPlan(date)} />}
        {item && session && <View style={agenda.gap}>
          {item.done ? <SecondaryButton label="Workout completed · View record" onPress={() => onHistory(date)} />
            : date <= today ? <Pressable style={[agenda.row, agenda.done]} accessibilityRole="button"
              onPress={() => onComplete(session, date)}>
              <View style={agenda.check}><Icon name="check" size={16} /></View>
              <Text style={[type.titleLg, agenda.ink]}>Mark workout done</Text>
            </Pressable> : null}
          {!item.done && activeWorkoutSessionId !== session.id &&
            <SecondaryButton label="Edit day" onPress={() => onEditDay(item.index, date)} />}
        </View>}
        {later.length > 0 && <View style={agenda.gap}>
          <Text accessibilityRole="header" style={[type.headlineMd, agenda.ink]}>{thisWeek ? 'Later this week' : 'Later in the week'}</Text>
          {later.map((row) => <Pressable key={row.key} accessibilityRole="button" style={[agenda.row, agenda.listItem]}
            onPress={() => onOpenWorkout(row.index, row.key)}>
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
  onBack,
  onAdjust,
  onOpenWorkout,
  onMoveDay,
  onEditDay,
  plan,
  date,
  logs,
  onKeep,
}: {
  sessions: WorkoutSession[];
  schedule: number[];
  category: WorkoutPlan['category'];
  onBack: () => void;
  onAdjust: () => void;
  onOpenWorkout: (index: number, date: string) => void;
  onMoveDay: (fromWeekday: number, toWeekday: number) => void;
  onEditDay: (index: number, date: string) => void;
  plan?: WorkoutPlan;
  date: string;
  logs: { workoutDate: string; plannedSessionId?: string; title: string }[];
  onKeep: () => void;
}) {
  const moveDates = currentWeekDates(new Date(date + 'T12:00:00'));
  const dates = schedule.map((weekday) => moveDates[weekdayOrder(weekday) - 1]);
  const [moveIndex, setMoveIndex] = useState<number | null>(null);
  const [actions, setActions] = useState<number | null>(null);
  const first = moveDates[0];
  const last = moveDates[6];
  const shortDate = (date: Date) => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const activeId = useGuidedWorkoutStore((state) =>
    state.active?.status === 'active' ? state.active.session.id : undefined);
  const canChange = (index: number) => {
    const key = localDateKey(dates[index]);
    return !!plan && key >= plan.weekOf && sessions[index].id !== activeId && !logs.some((log) => log.workoutDate === key &&
      (log.plannedSessionId ? log.plannedSessionId === sessions[index].id : log.title === sessions[index].title));
  };
  const openDate = actions === null ? '' : localDateKey(dates[actions]);
  const skipped = plan?.dayEdits?.[openDate];
  const restore = useProductionStore((state) => state.editWorkoutDate);
  return (
    <>
      <FlowHeader eyebrow="Workouts" title="Edit plan" onBack={onBack} />
      <View style={[agenda.row, agenda.nav]}>
        <Text style={[type.titleLg, agenda.ink, agenda.fill]}>{shortDate(first)}{' \u2013 '}{shortDate(last)}</Text>
        <TextButton label="Rebuild week" onPress={onAdjust} />
      </View>
      {moveDates.map((date) => {
        const key = localDateKey(date);
        const index = schedule.indexOf(date.getDay());
        const session = plan && key >= plan.weekOf ? workoutForDate(sessions[index], plan.dayEdits?.[key]) : undefined;
        const override = plan?.dayEdits?.[key];
        const daySkipped = index >= 0 && override?.status === 'skipped' && override.session.id === sessions[index].id;
        const today = key === localDateKey(new Date());
        return <View key={key} style={[agenda.row, agenda.listItem]}>
          <View style={[dayStyles.date, today && dayStyles.today]}>
            <Text style={[type.labelSm, today ? dayStyles.light : agenda.ink]}>{shortWeekday(date)}</Text>
            <Text style={[type.titleLg, today ? dayStyles.light : agenda.ink]}>{date.getDate()}</Text>
          </View>
          {session ? <Pressable accessibilityRole="button" accessibilityLabel={'View ' + shortWeekday(date) + ' session, ' + session.title} style={[agenda.row, agenda.fill, agenda.link]}
            onPress={() => onOpenWorkout(index, key)}>
            <ExerciseVisual visualId={session.exercises[0]?.visualId ?? 'home_pushup'} style={styles.exerciseImage} />
            <View style={agenda.fill}>
              <Text style={[type.titleLg, agenda.ink]}>{session.title}</Text>
              <Text style={[type.bodySm, styles.secondaryText]}>{categoryLabel(session.category ?? category)}{' \u00b7 '}{session.durationMinutes} min</Text>
            </View>
          </Pressable> : <View style={[agenda.fill, agenda.row]}>
            <Icon name="moon" size={20} />
            <Text style={[type.titleMd, styles.secondaryText]}>{daySkipped ? 'Skipped' : 'Rest day'}</Text>
          </View>}
          {(session || daySkipped) && canChange(index) && <Pressable accessibilityRole="button"
            accessibilityLabel={'Options for ' + shortWeekday(date)} style={dayStyles.control} onPress={() => setActions(index)}>
            <Icon name="edit" size={18} />
          </Pressable>}
        </View>;
      })}
      <PrimaryButton label="Week overview" onPress={onKeep} />
      {actions !== null && <ActionSheet visible title={workoutForDate(sessions[actions], skipped)?.title ?? sessions[actions].title} eyebrow={formatLongDate(dates[actions])}
        onClose={() => setActions(null)}>
        {skipped && skipped.status === 'skipped' ? <PrimaryButton label="Restore workout" onPress={() => {
          if (plan) restore(plan.id, openDate, { status: 'edited', session: skipped.session });
          setActions(null);
        }} /> : <>
          <PrimaryButton label="Edit day" onPress={() => { setActions(null); onEditDay(actions, openDate); }} />
          {!plan?.dayEdits?.[openDate] && <SecondaryButton label="Move workout" onPress={() => { setActions(null); setMoveIndex(actions); }} />}
        </>}
      </ActionSheet>}
      <ActionSheet visible={moveIndex !== null} onClose={() => setMoveIndex(null)} eyebrow="Move workout" title="Choose a day">
        {moveDates.map((date) => {
          const targetWeekday = date.getDay();
          const currentDay = moveIndex !== null && schedule[moveIndex] === targetWeekday;
          const occupiedIndex = schedule.indexOf(targetWeekday);
          const locked = currentDay || !plan || localDateKey(date) < plan.weekOf || !!plan.dayEdits?.[localDateKey(date)] || (occupiedIndex >= 0 && !canChange(occupiedIndex));
          return (
          <Pressable key={date.toISOString()} disabled={locked} onPress={() => { if (moveIndex !== null) onMoveDay(schedule[moveIndex], targetWeekday); setMoveIndex(null); }} style={[styles.moveDayOption, locked && styles.disabledOption]} accessibilityRole="button" accessibilityLabel={`${currentDay ? 'Current day' : locked ? 'Unavailable' : occupiedIndex >= 0 ? 'Swap with' : 'Move to'} ${formatLongDate(date)}`}>
            <Text style={[type.titleMd, styles.primaryText]}>{formatLongDate(date)}</Text>
            <Text style={[type.labelSm, styles.secondaryText]}>{currentDay ? 'Current day' : locked ? 'Unavailable' : occupiedIndex >= 0 ? `Swap with ${sessions[occupiedIndex]?.title}` : 'Move here · rest day'}</Text>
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

function WorkoutDaySheet({ session, date, edit, editable, duration, category, level, focus, close, save, start, complete }: {
  session: WorkoutSession;
  date: string;
  edit: boolean;
  editable: boolean;
  duration: number;
  category: WorkoutPlan['category'];
  level: WorkoutPlan['level'];
  focus: WorkoutFocus;
  close: () => void;
  save: (change: WorkoutOccurrence<WorkoutSession>) => void;
  start?: () => void;
  complete?: () => void;
}) {
  const [editing, setEditing] = useState(edit && editable);
  const [draft, setDraft] = useState(session);
  const [swap, setSwap] = useState<number>();
  const [expanded, setExpanded] = useState<string>();
  const [settings, setSettings] = useState(false);
  const [confirm, setConfirm] = useState<'skip' | 'remove' | 'discard'>();
  const [removed, setRemoved] = useState<{ exercise: PlannedExercise; index: number }>();
  const [nextCategory, setNextCategory] = useState(session.category ?? category);
  const [nextFocus, setNextFocus] = useState(session.goalFocus ?? focus);
  const selected = swap == null ? undefined : draft.exercises[swap];
  const day = formatLongDate(new Date(date + 'T12:00:00'));
  const leave = () => {
    if (confirm) setConfirm(undefined);
    else if (selected) setSwap(undefined);
    else if (settings) setSettings(false);
    else if (draft !== session) setConfirm('discard');
    else close();
  };
  const applySettings = () => {
    if (nextCategory !== (draft.category ?? category) || nextFocus !== (draft.goalFocus ?? focus)) {
      const replacement = buildWorkoutPlan({
        category: nextCategory, level, durationMinutes: duration, daysPerWeek: 1,
        availableEquipment: nextCategory === 'calisthenics' ? [] : undefined,
        weeklyFocus: nextFocus, seed: session.id + ':' + date + ':' + nextCategory + ':' + nextFocus,
      })[0];
      if (!replacement) {
        Alert.alert('No matching workout', 'Choose another training type or focus for this day.');
        return;
      }
      setDraft({ ...replacement, id: session.id });
      setRemoved(undefined);
    }
    setSettings(false);
  };
  const title = confirm === 'discard' ? 'Discard changes?' : confirm === 'remove' ? 'Delete this day?' :
    confirm === 'skip' ? 'Skip this day?' : selected ? 'Swap exercise' : settings ? 'Workout and focus' :
      editing ? 'Edit day' : session.title;
  return <ActionSheet key={confirm ?? selected?.id ?? (settings ? 'settings' : editing ? 'editing' : 'session')} visible eyebrow={editing ? day : duration + ' MIN / ' + categoryLabel(session.category ?? category)}
    title={title} onClose={leave}>
    {confirm ? <>
      <Text style={[type.bodyLg, styles.primaryText]}>
        {confirm === 'discard' ? 'Your exercise changes will be lost.' : confirm === 'skip'
          ? 'Skip ' + session.title + ' on ' + day + '? You can restore it from Edit plan.'
          : 'Remove ' + session.title + ' on ' + day + ' only? This date will become a rest day.'}
      </Text>
      <PrimaryButton label={confirm === 'discard' ? 'Discard changes' : confirm === 'skip' ? 'Skip this day' : 'Delete this day'}
        onPress={() => {
          if (confirm === 'discard') close();
          else if (confirm === 'skip') save({ status: 'skipped', session });
          else save({ status: 'removed', sessionId: session.id });
        }} />
      <SecondaryButton label="Keep editing" onPress={() => setConfirm(undefined)} />
    </> : settings ? <>
      <ChoiceGroup label="Workout" value={nextCategory} options={dayCategories} onChange={setNextCategory} />
      <ChoiceGroup label="Focus" value={nextFocus} options={focuses} onChange={setNextFocus} />
      <Text style={[type.bodyMd, styles.secondaryText]}>Changing either option replaces the exercise list for this date.</Text>
      <PrimaryButton label="Preview exercises" onPress={applySettings} />
      <SecondaryButton label="Cancel" onPress={() => setSettings(false)} />
    </> : selected ? <>
      <Text style={[type.titleLg, styles.primaryText]}>{selected.name}</Text>
      {selected.alternatives.map((alternative) => {
        const used = draft.exercises.some((move) => move.id === alternative.id);
        return <Pressable key={alternative.id} accessibilityRole="button" disabled={used}
          accessibilityLabel={'Choose ' + alternative.name}
          accessibilityState={{ disabled: used }} style={[dayStyles.row, used && styles.disabledOption]}
          onPress={() => {
            const replacement = {
              ...alternative,
              alternatives: [withoutAlternatives(selected),
                ...selected.alternatives.filter((option) => option.id !== alternative.id)],
            };
            setRemoved(undefined);
            setDraft({ ...draft, exercises: draft.exercises.map((item, index) => index === swap ? replacement : item) });
            setSwap(undefined);
          }}>
          <ExerciseVisual visualId={alternative.visualId} style={styles.exerciseImage} />
          <View style={styles.generatedCopy}>
            <Text style={[type.titleMd, styles.primaryText]}>{alternative.name}</Text>
            <Text style={[type.bodySm, styles.secondaryText]}>{used ? 'Already in this session' : alternative.prescription}</Text>
          </View>
          <ForwardIcon color={palette.primary} />
        </Pressable>;
      })}
      <SecondaryButton label="Keep original" onPress={() => setSwap(undefined)} />
    </> : <>
      {editing && <View style={dayStyles.toolbar}>
        <Text style={[type.titleLg, styles.generatedCopy, styles.primaryText]}>{draft.title}</Text>
        <TextButton accessibilityLabel="Change workout and focus" label={categoryLabel(draft.category ?? category) + ' / ' + focusLabel(draft.goalFocus ?? focus)}
          onPress={() => {
            setNextCategory(draft.category ?? category);
            setNextFocus(draft.goalFocus ?? focus);
            setSettings(true);
          }} />
      </View>}
      <View>
        {draft.exercises.map((exercise, index) => {
          const open = expanded === exercise.id;
          return <View key={exercise.id}>
            <View style={dayStyles.row}>
              <Pressable style={dayStyles.main} accessibilityRole="button" accessibilityState={{ expanded: open }}
                onPress={() => setExpanded(open ? undefined : exercise.id)}>
                <ExerciseVisual visualId={exercise.visualId} style={styles.exerciseImage} />
                <View style={styles.generatedCopy}>
                  <Text style={[type.titleMd, styles.primaryText]}>{exercise.name}</Text>
                  <Text style={[type.bodySm, styles.secondaryText]}>{exercise.prescription}</Text>
                </View>
                {!editing && <ForwardIcon color={palette.primary} />}
              </Pressable>
              {editing && <>
                {!!exercise.alternatives.length && <Pressable accessibilityRole="button" accessibilityLabel={'Swap ' + exercise.name}
                  style={[dayStyles.control, dayStyles.swap]} onPress={() => setSwap(index)}>
                  <Icon name="swap" size={20} />
                </Pressable>}
                <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + exercise.name}
                  style={dayStyles.control} onPress={() => {
                    if (draft.exercises.length === 1) { setConfirm('remove'); return; }
                    setRemoved({ exercise, index });
                    setDraft({ ...draft, exercises: draft.exercises.filter((_, i) => i !== index) });
                  }}>
                  <Icon name="trash" color={palette.error} size={20} />
                </Pressable>
              </>}
            </View>
            {open && <View style={styles.instructionList}>
              <Instruction label="Set up" copy={exercise.instructions.setup} />
              <Instruction label="Move" copy={exercise.instructions.movement} />
              <Instruction label="Breathe" copy={exercise.instructions.breathing} />
              <Instruction label="Finish" copy={exercise.instructions.completion} />
            </View>}
          </View>;
        })}
      </View>
      {editing ? <>
        {removed && <TextButton label={'Undo removal of ' + removed.exercise.name} onPress={() => {
          const exercises = [...draft.exercises];
          exercises.splice(removed.index, 0, removed.exercise);
          setDraft({ ...draft, exercises });
          setRemoved(undefined);
        }} />}
        <View style={dayStyles.actions}>
          <Pressable accessibilityRole="button" style={[dayStyles.control, dayStyles.secondary]} onPress={() => setConfirm('skip')}>
            <Text style={[type.titleMd, styles.primaryText]}>Skip day</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={[dayStyles.control, agenda.fill]} onPress={() => setConfirm('remove')}>
            <Text style={[type.titleMd, { color: palette.error }]}>Delete day</Text>
          </Pressable>
        </View>
        <PrimaryButton label="Save changes" onPress={() => {
          if (draft === session) close();
          else save({ status: 'edited', session: draft });
        }} />
      </> : <>
        {editable && <PrimaryButton label="Edit day" onPress={() => setEditing(true)} />}
        {start && <SecondaryButton label="Start workout" onPress={start} />}
        {complete && <TextButton label="Mark complete" onPress={complete} />}
        <TextButton label={expanded === 'warmup' ? 'Hide warm-up' : 'Warm-up and cooldown'}
          onPress={() => setExpanded(expanded === 'warmup' ? undefined : 'warmup')} />
        {expanded === 'warmup' && <>
          <Instruction label="Warm up" copy={session.warmup} />
          <Instruction label="Cool down" copy={session.cooldown} />
          <Instruction label="Progression" copy={session.progression} />
        </>}
      </>}
    </>}
  </ActionSheet>;
}

const dayStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.outlineVariant },
  main: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: spacing.sm },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', flexWrap: 'wrap' },
  secondary: { backgroundColor: palette.surfaceContainer, borderRadius: radii.md, flexGrow: 1, paddingHorizontal: spacing.md },
  control: { minHeight: spacing['2xl'], minWidth: spacing['2xl'], justifyContent: 'center', alignItems: 'center' },
  swap: { backgroundColor: palette.surfaceContainer, borderRadius: radii.md },
  date: { width: spacing['2xl'], minHeight: spacing['2xl'], alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm },
  today: { backgroundColor: palette.primary },
  light: { color: palette.onPrimary },
});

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
    paddingHorizontal: spacing.md,
    minHeight: spacing['2xl'],
    marginTop: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHighest,
  },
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
