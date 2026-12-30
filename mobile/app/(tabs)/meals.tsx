import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { TrackerTitle } from '@/components/ui/TrackerTitle';
import { PlannedMealRow } from '@/components/meals/PlannedMealRow';
import { WeekDateStrip } from '@/components/meals/WeekDateStrip';
import { PlanGroceries } from '@/components/meals/PlanGroceries';
import { CalorieRing } from '@/components/meals/CalorieRing';
import { DynamicMealCard } from '@/components/meals/DynamicMealCard';
import { MacroProgress } from '@/components/meals/MacroProgress';
import { MealsSegmentedControl, type MealsMode } from '@/components/meals/MealsSegmentedControl';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { QuickActionTile } from '@/components/ui/QuickActionTile';
import { Icon } from '@/components/ui/Icon';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { localDateKey, mealWindowFor } from '@/lib/meals/dates';
import { recipeCatalog } from '@/lib/meals/catalog';
import { planDayMeetsTarget, planDayTotals, recommendForNow } from '@/lib/meals/recommendations';
import { recipeImageUri } from '@/lib/meals/recipeImages';
import { calculateMealTotals } from '@/lib/meals/totals';
import type { DailyNutritionTarget, MealLogRecord, MealPlan, MealPlanEntry, MealPlanTargets } from '@/lib/meals/types';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { buildDailyDecisionContext } from '@/lib/dailyDecisionSystem';
import { confirmDestructiveAction } from '@/lib/forms/confirmDestructiveAction';
import { currentMealPlan, loggedMealForEntry, mealPlanDates, mealsForDate, nextPlannedMeal, plannedTime } from '@/lib/meals/planPresentation';
import { dailyGoalsFor, mealSettingsFor, unresolvedFoodExclusion } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { useDecisionStore } from '@/stores/useDecisionStore';

export default function MealsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; selectedDate?: string; date?: string; capture?: string }>();
  const [mode, setMode] = useState<MealsMode>(params.mode === 'plan' ? 'plan' : 'today');
  const [selectedDate, setSelectedDate] = useState(() => localDateKey(new Date()));
  const [staleDismissed, setStaleDismissed] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const user = useMealsStore(activeMealsUser);
  const ensureTarget = useMealsStore((state) => state.ensureTarget);
  const deleteMeal = useMealsStore((state) => state.deleteMeal);
  const undoMealDeletion = useMealsStore((state) => state.undoMealDeletion);
  const dismissMealDeletion = useMealsStore((state) => state.dismissMealDeletion);
  const deletePlanDay = useMealsStore((state) => state.deletePlanDay);
  const deletePlan = useMealsStore((state) => state.deletePlan);

  useEffect(() => {
    if (user?.profile) ensureTarget();
  }, [ensureTarget, user?.profile]);

  useEffect(() => {
    if (params.mode === 'plan' || params.mode === 'today') setMode(params.mode);
  }, [params.mode]);

  useEffect(() => {
    if (params.capture === '1') {
      setCaptureOpen(true);
      router.setParams({ capture: undefined });
    }
  }, [params.capture, router]);

  const undo = user?.undo;
  useEffect(() => {
    if (!undo) return;
    const elapsed = Date.now() - new Date(undo.createdAt).getTime();
    const timeout = setTimeout(dismissMealDeletion, Math.max(0, (undo.kind === 'planned-meal-added' ? 15000 : 6000) - elapsed));
    return () => clearTimeout(timeout);
  }, [dismissMealDeletion, undo]);

  const today = localDateKey(new Date());
  const diaryDate = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : today;
  const todayMeals = useMemo(
    () => user?.meals.filter((meal) => meal.localDate === diaryDate) ?? [],
    [diaryDate, user?.meals],
  );
  const foodPreferences = useTrackerPreferences((state) => state.values.meals);
  const upcomingEntry = diaryDate === today
    ? nextPlannedMeal(user?.plans ?? [], user?.meals ?? [], today, new Date(), foodPreferences?.mealTimes)
    : undefined;
  const openPlannedRecipe = (entry: MealPlanEntry) => router.push({
    pathname: '/meals/recipe',
    params: { id: entry.recipeId ?? 'missing', entryId: entry.id },
  });
  const totals = useMemo(() => calculateMealTotals(todayMeals), [todayMeals]);
  const target = dailyGoalsFor(foodPreferences, user?.targets[diaryDate] ?? null);
  const remainingCalories = target?.calories == null ? null : target.calories - totals.calories;
  const plan = currentMealPlan(user?.plans ?? [], params.selectedDate ?? today);
  const planDates = useMemo(() => (plan ? mealPlanDates(plan) : []), [plan]);
  const dates = planDates;
  const profileStale = user?.profile
    ? Date.now() - new Date(user.profile.updatedAt).getTime() > 30 * 24 * 60 * 60 * 1000
    : false;

  useEffect(() => {
    if (mode !== 'plan') return;
    const requested = params.selectedDate;
    setSelectedDate((previous) => requested && dates.includes(requested) ? requested :
      dates.includes(previous) ? previous : dates.includes(today) ? today : dates[0] ?? '');
  }, [dates, mode, params.selectedDate, today]);

  const confirmMealDelete = (meal: MealLogRecord) => {
    confirmDestructiveAction('Delete meal?', `${meal.name} will be removed from your diary.`, 'Delete meal', () => deleteMeal(meal.id));
  };
  const closeCapture = () => {
    setCaptureOpen(false);
    setLookupOpen(false);
  };
  const openCaptureRoute = (route: string) => {
    closeCapture();
    router.push(route);
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.md, paddingBottom: spacing['2xl'] },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <TrackerTitle title="Meals" />
        <MealsSegmentedControl value={mode} onChange={setMode} />
        {mode === 'today' && diaryDate !== today ? (
          <QuickActionTile icon="calendar" label={diaryDate} detail="Return to today" onPress={() => router.setParams({ date: today })} />
        ) : null}
        {mode === 'today' && <View style={styles.diaryHeader}>
          <Text style={[type.bodyMd, { color: palette.primary, flex: 1 }]}>{new Date(diaryDate + 'T12:00:00').toLocaleDateString('en-ZA', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/history', params: { filter: 'meals', date: diaryDate } })} style={styles.textButton}>
            <Text style={[type.titleMd, { color: palette.primary }]}>History  ›</Text>
          </Pressable>
        </View>}
        {mode === 'today' ? (
          <TodayMode
            user={user}
            meals={todayMeals}
            isToday={diaryDate === today}
            upcomingEntry={upcomingEntry}
            onOpenPlanned={openPlannedRecipe}
            shortcuts={<View style={styles.captureBar}>
              {([
                ['search', 'Search', '/meals/search'], ['barcode', 'Scan', '/meals/camera?mode=barcode'],
                ['camera', 'Photo', '/meals/camera'], ['plus', 'Quick add', ''],
              ] as const).map(([icon, label, route]) => <Pressable key={label} accessibilityRole="button"
                accessibilityLabel={route ? label : 'Log a meal'} style={styles.captureItem}
                onPress={() => route ? openCaptureRoute(route) : setCaptureOpen(true)}>
                <Icon name={icon} size={24} /><Text style={[type.bodyMd, { color: palette.primary }]}>{label}</Text>
              </Pressable>)}
            </View>}
            target={target}
            totals={totals}
            remainingCalories={remainingCalories}
            profileStale={foodPreferences?.targets === undefined && profileStale && !staleDismissed}
            onDismissStale={() => setStaleDismissed(true)}
            onEditMeal={(meal) =>
              router.push({ pathname: meal.components?.length ? '/meals/manual-parts' : '/meals/manual', params: { id: meal.id } })
            }
            onDeleteMeal={confirmMealDelete}
            onUpdateProfile={() => router.push('/meals/plan-builder?profile=1')}
            onOpenProfile={() => router.push('/meals/plan-builder?profile=1')}
            onOpenRecipe={(recipeId) =>
              router.push({ pathname: '/meals/recipe', params: { id: recipeId } })
            }
            onReviewRecipe={(recipeId) =>
              router.push({ pathname: '/meals/recipe', params: { id: recipeId, suggestion: '1' } })
            }
          />
        ) : (
          <PlanMode
            plan={plan}
            target={plan?.targets === undefined ? user?.targets[selectedDate] ?? target : plan.targets}
            hasExpiredPlan={!!user?.plans.length && !plan}
            selectedDate={selectedDate}
            dates={dates}
            onSelectDate={(day) => {
              setSelectedDate(day);
              if (params.selectedDate) router.setParams({ selectedDate: day });
            }}
            onOpenRecipe={openPlannedRecipe}
            meals={user?.meals ?? []}
            onOpenLog={(meal) => router.push({ pathname: '/history', params: { date: meal.localDate } })}
            onCreatePlan={() => router.push({ pathname: '/meals/plan-builder', params: { date: params.selectedDate ?? today } })}
            onEditEntry={(entry) =>
              router.push({ pathname: '/meals/substitute', params: { id: entry.id } })
            }
            onEditDay={() =>
              plan &&
              router.push({
                pathname: '/meals/edit-day',
                params: { planId: plan.id, localDate: selectedDate },
              })
            }
            onAdjustDay={() =>
              plan &&
              router.push({
                pathname: '/meals/adjust',
                params: { planId: plan.id, localDate: selectedDate },
              })
            }
            onClearDay={() => plan && confirmClearDay(plan, selectedDate, deletePlanDay)}
            onDeletePlan={() => plan && confirmDeletePlan(plan, deletePlan)}
          />
        )}
      </ScrollView>
      <ActionSheet title="Log a meal" visible={captureOpen} onClose={closeCapture}>
        <QuickActionTile label="Enter details" detail="Type the values or fill from a description." icon="edit" onPress={() => openCaptureRoute('/meals/manual')} />
        <QuickActionTile label="Build from ingredients" icon="meals" onPress={() => openCaptureRoute('/meals/manual-parts')} />
        <View style={styles.lookupGroup}>
          <Pressable
            onPress={() => setLookupOpen((current) => !current)}
            style={styles.lookupHeader}
            accessibilityRole="button"
            accessibilityState={{ expanded: lookupOpen }}
          >
            <View style={styles.lookupIcon}><Icon name="search" size={spacing.lg} color={palette.primary} /></View>
            <Text style={[type.titleMd, styles.lookupTitle]}>Look up or scan</Text>
            <Icon name={lookupOpen ? 'close' : 'plus'} size={spacing.md} color={palette.primary} />
          </Pressable>
          {lookupOpen ? (
            <View style={styles.lookupOptions}>
              <QuickActionTile label="Search food" icon="search" onPress={() => openCaptureRoute('/meals/search')} />
              <QuickActionTile label="Scan barcode" icon="barcode" onPress={() => openCaptureRoute('/meals/camera?mode=barcode')} />
              <QuickActionTile label="Take a photo" icon="camera" onPress={() => openCaptureRoute('/meals/camera')} />
            </View>
          ) : null}
        </View>
      </ActionSheet>

      {user?.undo ? (
        <View style={[styles.undo, { bottom: insets.bottom + 82 }]}>
          <Text style={[type.bodySm, styles.undoText]} numberOfLines={1}>
            {user.undo.record.name} {user.undo.kind === 'planned-meal-added' ? 'logged' : 'deleted'}
          </Text>
          <Pressable
            onPress={undoMealDeletion}
            style={styles.undoButton}
            accessibilityRole="button"
          >
            <Icon name="undo" size={16} color={palette.primary} />
            <Text style={[type.labelSm, { color: palette.primary }]}>Undo</Text>
          </Pressable>
          <Pressable
            onPress={dismissMealDeletion}
            style={styles.undoDismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss deleted meal notice"
          >
            <Icon name="close" size={16} color={palette.onSurfaceVariant} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function TodayMode({
  user,
  meals,
  target,
  totals,
  remainingCalories,
  profileStale,
  onDismissStale,
  onEditMeal,
  onDeleteMeal,
  onOpenProfile,
  onUpdateProfile,
  isToday,
  upcomingEntry,
  onOpenPlanned,
  shortcuts,
  onOpenRecipe,
  onReviewRecipe,
}: {
  user: ReturnType<typeof activeMealsUser>;
  meals: MealLogRecord[];
  target: MealPlanTargets | null;
  totals: ReturnType<typeof calculateMealTotals>;
  remainingCalories: number | null;
  profileStale: boolean;
  onDismissStale: () => void;
  onEditMeal: (meal: MealLogRecord) => void;
  onDeleteMeal: (meal: MealLogRecord) => void;
  isToday: boolean;
  upcomingEntry?: MealPlanEntry;
  onOpenPlanned: (entry: MealPlanEntry) => void;
  shortcuts: React.ReactNode;
  onOpenProfile: () => void;
  onUpdateProfile: () => void;
  onOpenRecipe: (recipeId: string) => void;
  onReviewRecipe: (recipeId: string) => void;
}) {
  const mealTimes = useTrackerPreferences((s) => s.values.meals?.mealTimes);
  return (
    <>
      <View style={styles.nutritionCard}>
        <CalorieRing consumed={totals.calories} target={target?.calories ?? null} />
        <View style={styles.macroColumn}>
          <MacroProgress
            label="Protein"
            value={totals.proteinG}
            target={target?.proteinG ?? null}
            color={palette.primary}
          />
          <MacroProgress
            label="Carbs"
            value={totals.carbsG}
            target={target?.carbsG ?? null}
            color={palette.carbs}
          />
          <MacroProgress
            label="Fat"
            value={totals.fatG}
            target={target?.fatG ?? null}
            color={palette.fats}
          />
          <Pressable onPress={onOpenProfile} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={[type.titleMd, { color: palette.primary }]}>
              {target ? 'Daily targets  ›' : 'Set targets  ›'}
            </Text>
          </Pressable>
        </View>
      </View>

      {profileStale ? (
        <View style={styles.reminder}>
          <Pressable onPress={onUpdateProfile} style={styles.reminderCopy} accessibilityRole="button">
            <Icon name="trend" size={20} color={palette.secondary} />
            <Text style={[type.bodySm, { color: palette.onSurface, flex: 1 }]}>
              Update weight and targets
            </Text>
          </Pressable>
          <Pressable
            onPress={onDismissStale}
            style={styles.dismiss}
            accessibilityLabel="Dismiss weight reminder"
          >
            <Icon name="close" size={16} color={palette.onSurfaceVariant} />
          </Pressable>
        </View>
      ) : null}

      {shortcuts}
      {upcomingEntry && (
        <View style={styles.suggestionBlock}>
          <SectionLabel>Next planned meal</SectionLabel>
          <DynamicMealCard
            title={upcomingEntry.name}
            recipeId={upcomingEntry.recipeId}
            imageUri={upcomingEntry.imageUri ?? recipeImageUri(upcomingEntry)}
            nutrition={upcomingEntry.nutrition}
            detail={titleCase(upcomingEntry.mealType) + ' · ' + plannedTime(upcomingEntry.mealType, mealTimes) + ' · Review portion'}
            onPress={() => onOpenPlanned(upcomingEntry)}
            actions={[{
              icon: 'plus', label: 'Review portion for ' + upcomingEntry.name,
              tone: 'primary', onPress: () => onOpenPlanned(upcomingEntry),
            }]}
          />
        </View>
      )}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[type.headlineMd, { color: palette.onSurface }]}>{isToday ? 'Logged today' : 'Logged meals'}</Text>
          <Text style={[type.labelSm, { color: palette.onSurfaceVariant }]}>
            {meals.length} {meals.length === 1 ? 'meal' : 'meals'}
          </Text>
        </View>
        <View style={styles.cardList}>
          {meals.map((meal) => (
            <DynamicMealCard
              key={meal.id}
              title={meal.name}
              recipeId={catalogRecipeId(meal.providerId)}
              imageUri={meal.imageUri}
              nutrition={meal.nutrition}
              detail={`${titleCase(meal.mealType)}  /  ${formatTime(meal.consumedAt)}`}
              onEdit={() => onEditMeal(meal)}
              onDelete={() => onDeleteMeal(meal)}
            />
          ))}
          {!meals.length ? (
            <EmptyState
              title="Nothing logged yet"
            />
          ) : null}
        </View>
      </View>
      {isToday && upcomingEntry?.mealType !== mealWindowFor(new Date()) && <SmartSuggestion
        user={user}
        target={target}
        remainingCalories={remainingCalories}
        meals={meals}
        onOpenRecipe={onOpenRecipe}
        onReviewRecipe={onReviewRecipe}
      />}

    </>
  );
}

function SmartSuggestion({
  user,
  target,
  remainingCalories,
  meals,
  onOpenRecipe,
  onReviewRecipe,
}: {
  user: ReturnType<typeof activeMealsUser>;
  target: MealPlanTargets | null;
  remainingCalories: number | null;
  meals: MealLogRecord[];
  onOpenRecipe: (recipeId: string) => void;
  onReviewRecipe: (recipeId: string) => void;
}) {
  const recordFeedback = useMealsStore((state) => state.recordSuggestionFeedback);
  const recordDecision = useDecisionStore((state) => state.record);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [suggestionCursor, setSuggestionCursor] = useState(0);
  const food = useTrackerPreferences((state) => state.values.meals);
  const profile = useMemo(() => user?.profile ? { ...user.profile, ...mealSettingsFor(food, user.profile) } : null,
    [food, user?.profile]);
  const unresolved = unresolvedFoodExclusion(food);
  const now = new Date();
  const decisionContext = buildDailyDecisionContext(now);
  const today = decisionContext.localDate;
  const currentMealType = mealWindowFor(now);
  const fullTarget = useMemo<DailyNutritionTarget | null>(() =>
    target?.calories != null && target.proteinG != null && target.carbsG != null && target.fatG != null
      ? { localDate: today, calculatedAt: new Date().toISOString(), calories: target.calories,
          proteinG: target.proteinG, carbsG: target.carbsG, fatG: target.fatG }
      : null,
    [target, today]);
  const currentWindowAlreadyLogged = meals.some((meal) => meal.mealType === currentMealType);
  const recentRecipeIds = useMemo(
    () =>
      user?.plans
        .flatMap((plan) =>
          plan.entries.map((entry) => entry.recipeId).filter((id): id is string => !!id),
        )
        .slice(-10) ?? [],
    [user?.plans],
  );
  const recommendation = useMemo(
    () =>
      profile && fullTarget && !unresolved && remainingCalories != null && remainingCalories >= 100
        ? recommendForNow({
            recipes: recipeCatalog,
            profile,
            target: fullTarget,
            meals,
            now: new Date(),
            recentRecipeIds,
          })
        : null,
    [meals, profile, recentRecipeIds, remainingCalories, fullTarget, unresolved],
  );
  const candidateKey = recommendation?.candidates.map((recipe) => recipe.id).join('|') ?? '';
  useEffect(() => {
    setSuggestionCursor(0);
    setDismissedIds([]);
  }, [candidateKey]);
  if (currentWindowAlreadyLogged) return null;
  if (!recommendation?.primary) return null;
  const available = recommendation.candidates.filter((recipe) => !dismissedIds.includes(recipe.id));
  const primary = available.length ? available[suggestionCursor % available.length] : null;
  if (!primary) return null;
  const includeSnack = shouldIncludeSnack(now, currentMealType, meals, remainingCalories);
  const suggested = [
    primary,
    ...(includeSnack && recommendation.snack &&
    recommendation.snack.id !== primary.id &&
    !dismissedIds.includes(recommendation.snack.id)
      ? [recommendation.snack]
      : []),
  ];
  const { rationale: decisionReason } = recommendation;
  return (
    <View style={styles.suggestionBlock}>
      <View style={styles.suggestion}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <SectionLabel>Suggested meal</SectionLabel>
        </View>
      </View>
      {suggested.map((recipe) => (
        <DynamicMealCard
          key={recipe.id}
          title={recipe.name}
          recipeId={recipe.id}
          imageUri={recipeImageUri(recipe)}
          nutrition={recipe.nutrition}
          detail={`${recipe.prepMinutes + recipe.cookMinutes} min / ${recipe.mealType}`}
          onPress={() => onOpenRecipe(recipe.id)}
          actions={[
            {
              icon: 'trash',
              label: `Not for me: ${recipe.name}`,
              tone: 'danger',
              onPress: () => {
                setDismissedIds((current) => [...current, recipe.id]);
                setSuggestionCursor(0);
                recordFeedback(recipe.id, 'dismissed', { mealType: recipe.mealType });
                recordDecision({ domain: 'meals', action: 'suggestion', outcome: 'dismissed', reason: decisionReason, localDate: today });
              },
            },
            {
              icon: 'swap',
              label: `Show another ${recipe.mealType}`,
              onPress: () => setSuggestionCursor((current) => current + 1),
            },
            {
              icon: 'plus',
              label: `Review portion for ${recipe.name}`,
              tone: 'primary',
              onPress: () => onReviewRecipe(recipe.id),
            },
          ]}
        />
      ))}
    </View>
  );
}

function PlanMode({
  plan,
  meals,
  onOpenLog,
  target,
  hasExpiredPlan,
  selectedDate,
  dates,
  onSelectDate,
  onOpenRecipe,
  onCreatePlan,
  onEditEntry,
  onEditDay,
  onAdjustDay,
  onClearDay,
  onDeletePlan,
}: {
  plan: MealPlan | null;
  meals: readonly MealLogRecord[];
  onOpenLog: (meal: MealLogRecord) => void;
  target: MealPlanTargets | null;
  hasExpiredPlan: boolean;
  selectedDate: string;
  dates: string[];
  onSelectDate: (date: string) => void;
  onOpenRecipe: (entry: MealPlanEntry) => void;
  onCreatePlan: () => void;
  onEditEntry: (entry: MealPlanEntry) => void;
  onEditDay: () => void;
  onAdjustDay: () => void;
  onClearDay: () => void;
  onDeletePlan: () => void;
}) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const router = useRouter();
  const times = useTrackerPreferences((s) => s.values.meals?.mealTimes);
  const removeEntry = useMealsStore((s) => s.deletePlanEntry);
  const entries = mealsForDate(plan, selectedDate, times);
  const plannedTotals = planDayTotals(entries);
  const { width, fontScale } = useWindowDimensions();
  const stackMetrics = (width - 56) / fontScale < 284;
  const metrics = [
    { label: 'Calories', amount: plannedTotals.calories, goal: target?.calories, unit: 'kcal' },
    { label: 'Protein', amount: plannedTotals.proteinG, goal: target?.proteinG, unit: 'g' },
    { label: 'Carbs', amount: plannedTotals.carbsG, goal: target?.carbsG, unit: 'g' },
    { label: 'Fat', amount: plannedTotals.fatG, goal: target?.fatG, unit: 'g' },
  ];
  const defaults = useTrackerPreferences((s) => s.values.meals);
  const selected = new Date(selectedDate + 'T12:00:00');
  return (
    <>
      {plan ? (
        <>
          <WeekDateStrip dates={dates} date={selectedDate || dates[0]} onChange={onSelectDate} showRange />
          <PlanGroceries plan={plan} weekIndex={Math.max(0, Math.floor(dates.indexOf(selectedDate) / 7))} />
          <View>
            <View style={styles.dayHeading}>
              <Text accessibilityRole="header" style={[type.headlineSm, styles.dayTitle]}>
                {selectedDate ? selected.toLocaleDateString(undefined, { weekday: 'long' }) + '’s meals' : plan.title}
              </Text>
              <Pressable onPress={() => setOptionsOpen(true)} style={styles.options} accessibilityRole="button">
                <Icon name="settings" size={17} /><Text style={[type.titleSm, styles.ink]}>Plan options</Text>
              </Pressable>
            </View>
            {defaults && !defaults.timesOnly && <Text style={[type.bodySm, styles.muted]}>
              {[...defaults.diet, defaults.servings + (defaults.servings === 1 ? ' serving' : ' servings'), defaults.minutes + ' min or less'].join(' · ')}
            </Text>}
          </View>
          <ActionSheet title="Plan options" visible={optionsOpen} onClose={() => setOptionsOpen(false)}>
            <QuickActionTile label="Edit plan" icon="edit" onPress={() => { setOptionsOpen(false); onCreatePlan(); }} />
            <QuickActionTile label="Log a meal" icon="plus" onPress={() => { setOptionsOpen(false); router.push('/meals/search'); }} />
            <QuickActionTile label="Adjust this day" icon="swap" disabled={!entries.length} onPress={() => { setOptionsOpen(false); onAdjustDay(); }} />
            <QuickActionTile label="Clear day" icon="calendar" disabled={!entries.length} onPress={() => { setOptionsOpen(false); onClearDay(); }} />
            <QuickActionTile label="Delete plan" icon="trash" accent={palette.error} onPress={() => { setOptionsOpen(false); onDeletePlan(); }} />
          </ActionSheet>
          {selectedDate && entries.length ? (
            <View style={styles.planNutrition}>
              <Text accessibilityRole="header" style={[type.titleMd, { color: palette.primary }]}>Planned nutrition</Text>
              <View style={styles.nutritionRow}>
                {metrics.map(({ label, amount, goal, unit }, index) => (
                  <View key={label} accessible accessibilityLabel={label + ', ' + Math.round(amount) + ' ' + unit +
                    (goal == null ? '' : ', goal ' + Math.round(goal) + ' ' + unit)}
                    style={[styles.metric, stackMetrics && styles.wideMetric, index % (stackMetrics ? 2 : 4) !== 0 && styles.metricDivider]}>
                    <Text style={[type.bodySm, styles.ink]}>{label}</Text>
                    <Text style={[type.titleLg, styles.ink]}>{Math.round(amount)}{unit === 'g' ? ' g' : ''}</Text>
                    {goal != null && <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>/ {Math.round(goal)} {unit}</Text>}
                  </View>
                ))}
              </View>
              {target && entries.length > 0 && !planDayMeetsTarget(entries, target) ? (
                <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>This day is outside your nutrition targets.</Text>
              ) : null}
            </View>
          ) : null}
          <View style={styles.timeline}>
            {entries.map((entry) => {
              const log = loggedMealForEntry(entry, meals);
              return <PlannedMealRow key={entry.id} entry={entry} logged={!!log}
                detail={titleCase(entry.mealType) + ' · ' + plannedTime(entry.mealType, times)}
                onOpen={() => log ? onOpenLog(log) : onOpenRecipe(entry)}
                onSwap={() => onEditEntry(entry)}
                onRemove={() => confirmDestructiveAction(
                  'Remove ' + entry.mealType + '?',
                  entry.name + ' will be removed from ' + selectedDate + ' only.',
                  'Remove', () => removeEntry(plan.id, entry.id),
                )}
              />;
            })}
            {!entries.length ? (
              <EmptyState
                title="No meals planned for this day"
              />
            ) : null}
          </View>
          <Pressable style={styles.editDay} accessibilityRole="button" disabled={!selectedDate} onPress={onEditDay}>
            <Icon name="edit" size={20} /><Text style={[type.titleLg, styles.ink]}>Edit day</Text>
          </Pressable>
        </>
      ) : (
        <View style={styles.planEmpty}>
          <Icon name="calendar" size={28} color={palette.primary} />
          <Text style={[type.titleLg, { color: palette.onSurface }]}>
            {hasExpiredPlan ? 'Your previous plan has ended' : 'No meal plan yet'}
          </Text>
          <Pressable onPress={onCreatePlan} style={styles.primaryButton} accessibilityRole="button">
            <Text style={[type.labelMd, { color: palette.onPrimary }]}>{hasExpiredPlan ? 'Generate this week' : 'Create my week'}</Text>
          </Pressable>
        </View>
      )}
    </>
  );
}

function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.empty}>
      <Text style={[type.titleMd, { color: palette.onSurface }]}>{title}</Text>
      {detail ? <Text style={[type.bodySm, { color: palette.onSurfaceVariant, marginTop: spacing.xs }]}>{detail}</Text> : null}
    </View>
  );
}

function confirmClearDay(
  plan: MealPlan,
  localDate: string,
  clear: (planId: string, date: string) => void,
) {
  confirmDestructiveAction('Clear this day?', 'This removes meals planned for the selected date.', 'Clear day', () => clear(plan.id, localDate));
}

function confirmDeletePlan(plan: MealPlan, remove: (planId: string) => void) {
  confirmDestructiveAction(
    'Delete full plan?',
    'This removes all planned meals for this plan.',
    'Delete plan',
    () => remove(plan.id),
  );
}

export function shouldIncludeSnack(
  now: Date,
  mealType: MealPlanEntry['mealType'],
  meals: MealLogRecord[],
  remainingCalories: number | null,
) {
  const hour = now.getHours();
  const betweenMeals = (hour >= 10 && hour < 12) || (hour >= 15 && hour < 18) || hour >= 21;
  const mealAlreadyLogged = meals.some((meal) => meal.mealType === mealType);
  return betweenMeals && (mealAlreadyLogged || (remainingCalories != null && remainingCalories < 500));
}


function formatTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
function titleCase(value: string) {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}
function catalogRecipeId(providerId?: string) {
  const match = providerId?.match(/^luminary:(recipe_[a-z0-9_]+):\d+$/);
  return match?.[1];
}
const styles = StyleSheet.create({
  lookupGroup: { backgroundColor: palette.surfaceContainerHigh, borderRadius: radii.md },
  lookupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  lookupIcon: {
    width: spacing.xl + spacing.sm, height: spacing.xl + spacing.sm, borderRadius: radii.md,
    alignItems: 'center', justifyContent: 'center', backgroundColor: palette.primaryContainer,
  },
  lookupTitle: { flex: 1, color: palette.onSurface },
  lookupOptions: { gap: spacing.xs, marginHorizontal: spacing.sm, marginBottom: spacing.sm, borderRadius: radii.md, backgroundColor: palette.surfaceContainerLow },
  root: { flex: 1, backgroundColor: palette.surface },
  pressed: { opacity: 0.74 },
  content: { width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: 18, gap: 12 },
  diaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  captureBar: { flexDirection: 'row', backgroundColor: palette.surfaceContainer, borderRadius: radii.md, paddingVertical: 9 },
  captureItem: { flex: 1, alignItems: 'center', gap: 5, minHeight: 50, justifyContent: 'center' },
  nutritionCard: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, borderBottomWidth: 1, borderColor: palette.outlineVariant },
  macroColumn: { flex: 1, minWidth: 0, gap: spacing.sm },
  reminder: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  reminderCopy: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dismiss: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.surfaceContainer,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  suggestionBlock: { gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  cardList: { gap: spacing.sm },
  empty: {
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  undo: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceBright,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
  },
  undoText: { color: palette.onSurface, flex: 1 },
  undoButton: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  undoDismiss: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  ink: { color: palette.primary },
  muted: { color: palette.onSurfaceVariant },
  dayHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  dayTitle: { flexGrow: 1, color: palette.primary },
  options: { minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center' },
  editDay: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 50, borderRadius: radii.md, backgroundColor: palette.action },
  textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  planNutrition: { gap: 8, padding: 10, backgroundColor: palette.surfaceContainerLow, borderRadius: radii.md },
  nutritionRow: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  metric: { flex: 1, alignItems: 'center' },
  wideMetric: { flexBasis: '50%', flexGrow: 0 },
  metricDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: palette.outlineVariant },
  timeline: { gap: 0 },
  planEmpty: {
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  primaryButton: {
    minHeight: 48,
    minWidth: 180,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: palette.primary,
    paddingHorizontal: spacing.lg,
  },
});
