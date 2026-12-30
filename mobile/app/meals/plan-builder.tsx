import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, type ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { PlannedMealRow } from '@/components/meals/PlannedMealRow';
import { shiftDay } from '@/lib/growth';
import { TrackerEditor } from '@/components/onboarding/TrackerEditors';
import { NutritionTargets } from '@/components/onboarding/NutritionTargets';
import { GoalButton } from '@/components/growth/GoalButton';
import { GroceryBudgetFields, groceryLimit } from '@/components/meals/GroceryBudgetFields';
import { foodRegion } from '@/lib/meals/foodRegion';
import { mealsForDate, plannedTime } from '@/lib/meals/planPresentation';
import { estimateGroceries, formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { useProductionStore } from '@/stores/useProductionStore';
import { shoppingPrices, buildShoppingList } from '@/lib/meals/shoppingList';
import { dailyGoalsFor, emptyFood, foodPreferencesSchema, type FoodPreferences, mealSettingsFor, unresolvedFoodExclusion } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { MealScreen } from '@/components/meals/MealScreen';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Icon } from '@/components/ui/Icon';
import { recipeImageUri } from '@/lib/meals/recipeImages';
import { planningRecipes, type PreparationMethod } from '@/lib/meals/catalog';
import { localDateKey } from '@/lib/meals/dates';
import { mealAiAvailable, rankWithMealAi } from '@/lib/meals/localMealAi';
import { buildCatalogPlan, catalogSubstitutions, isRecipeAllowed, planNutritionGaps, type PreparationBalance } from '@/lib/meals/recommendations';
import type { NutritionProfile, MealPlan, MealPlanEntry, MealType } from '@/lib/meals/types';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';

const planMealTypes = ['breakfast', 'lunch', 'dinner'] as const;
const previewDayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const preparationChoices: { value: PreparationMethod; label: string }[] = [
  { value: 'air-fryer', label: 'Air fryer' },
  { value: 'one-pan', label: 'One pan' },
  { value: 'stovetop', label: 'Stovetop' },
  { value: 'oven', label: 'Oven' },
  { value: 'no-cook', label: 'No cook' },
  { value: 'slow-cooker', label: 'Slow cooker' },
];

export default function PlanBuilderScreen() {
  const router = useRouter();
  const { date, profile: editProfile, times: editTimes } = useLocalSearchParams<{ date?: string; profile?: string; times?: string }>();
  const scroll = useRef<ScrollView>(null);
  const focusEditor = useRef(editProfile === '1' || editTimes === '1');
  const jumpToEditor = (y: number) => {
    if (!focusEditor.current || !scroll.current) return;
    focusEditor.current = false;
    scroll.current.scrollTo({ y: Math.max(0, y - spacing.md), animated: false });
  };
  const user = useMealsStore(activeMealsUser);
  const ensureTarget = useMealsStore((state) => state.ensureTarget);
  const replacePlans = useMealsStore((state) => state.replacePlans);
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [mealTypes, setMealTypes] = useState<MealType[]>(['breakfast', 'lunch', 'dinner']);
  const [snackLimit, setSnackLimit] = useState<0 | 1 | undefined>();
  const [highProtein, setHighProtein] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [planError, setPlanError] = useState('');
  const [adjustOpen, setAdjustOpen] = useState(false);
  const savedAllowance = useProductionStore((state) => state.groceryAllowance);
  const setAllowance = useProductionStore((state) => state.setGroceryAllowance);
  const [budget, setBudget] = useState<string>();
  const [draftPeriod, setDraftPeriod] = useState<'week' | 'month'>();
  const amount = budget ?? (savedAllowance ? String(savedAllowance.limitCents / 100) : '');
  const budgetPeriod = draftPeriod ?? savedAllowance?.period ?? 'month';
  const limitCents = groceryLimit(amount);
  const allowance = limitCents === null ? null : { limitCents, period: budgetPeriod };
  const expenses = useProductionStore((state) => state.expenses);
  const savedPrices = useProductionStore((state) => state.groceryPrices);
  const prices = useMemo(() => shoppingPrices(savedPrices), [savedPrices]);
  const [ignoreAllowance, setIgnoreAllowance] = useState(false);
  const [useAi, setUseAi] = useState(false);
  const [totalsOnly, setTotalsOnly] = useState(false);
  const [draft, setPreview] = useState<{
    owner: string;
    plan: MealPlan;
    days: number;
    gaps: number;
    note?: string;
  } | null>(null);
  const [previewDay, setPreviewDay] = useState(0);
  const [swapId, setSwapId] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const owner = useMealsStore((state) => state.activeUserId);
  const [preparationMethods, setPreparationMethods] = useState<PreparationMethod[]>([]);
  const [preparationBalance, setPreparationBalance] = useState<PreparationBalance>('spread');
  const today = localDateKey(new Date());
  const initialDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today;
  const [requestedDate, setRequestedDate] = useState(initialDate);
  const requestedDay = new Date(requestedDate + 'T12:00:00');
  const start = period === 'month' ? requestedDate.slice(0, 7) + '-01' : requestedDate;
  const days = period === 'month'
    ? new Date(requestedDay.getFullYear(), requestedDay.getMonth() + 1, 0).getDate()
    : 7;
  const savedProfile = user?.profile;
  const storedFood = useTrackerPreferences((state) => state.values.meals);
  const [foodDraft, setFoodDraft] = useState<FoodPreferences>();
  const [profileDraft, setProfileDraft] = useState<NutritionProfile>();
  const updateProfile = useMealsStore((state) => state.updateProfile);
  const foodDefaults = foodDraft ?? storedFood;
  const currentProfile = profileDraft ?? savedProfile;
  const defaults = foodDefaults && !foodDefaults.timesOnly ? foodDefaults : {
    ...emptyFood, minutes: currentProfile?.maxPrepMinutes ?? 60, mealTimes: foodDefaults?.mealTimes, timesOnly: true,
  };
  const food = {
    ...defaults,
    diet: defaults.replacesProfileDiet ? defaults.diet : [...new Set([...(currentProfile?.dietaryPreferences ?? []), ...defaults.diet])],
    allergies: defaults.allergies ?? currentProfile?.foodAllergies,
    dislikes: defaults.dislikes ?? currentProfile?.dislikedIngredients,
  };
  const { servings, minutes, mealTimes: times } = food;
  const updateFood = (next: FoodPreferences) => {
    setPlanError('');
    setFoodDraft(next);
  };
  const saveSettings = () => {
    if (!owner || useMealsStore.getState().activeUserId !== owner) {
      setPlanError('Please reopen Meals once your account is ready.');
      return false;
    }
    if (amount.trim() && limitCents === null) {
      setPlanError('Enter a grocery amount from R0 to R1 000 000 or leave it blank.');
      return false;
    }
    if (foodDraft && !foodPreferencesSchema.safeParse(foodDraft).success) {
      setPlanError('Review your daily targets and foods to avoid.');
      return false;
    }
    if (currentProfile && (profileDraft || (foodDraft && !foodDraft.timesOnly))) {
      updateProfile({
        ...currentProfile,
        dietaryPreferences: food.diet,
        foodAllergies: food.allergies,
        dislikedIngredients: food.dislikes,
        maxPrepMinutes: minutes,
        countryCode: foodRegion(),
        updatedAt: new Date().toISOString(),
      });
    }
    if (foodDraft) useTrackerPreferences.getState().apply({ meals: foodDraft });
    if (budget !== undefined || draftPeriod) setAllowance(allowance);
    return true;
  };
  const end = shiftDay(new Date(start + 'T12:00:00'), days - 1);
  const move = (step: number) => {
    const next = new Date(start + 'T12:00:00');
    if (period === 'month') next.setMonth(next.getMonth() + step);
    else next.setDate(next.getDate() + step * 7);
    const key = localDateKey(next);
    setRequestedDate(key < initialDate ? initialDate : key);
  };
  const unresolved = unresolvedFoodExclusion(foodDefaults);
  const savedTarget = dailyGoalsFor(foodDefaults, user?.targets[today] ?? null);
  const target = totalsOnly ? null : savedTarget ?? null;
  const preview = draft?.owner === owner ? draft : null;
  const estimate = preview ? estimateGroceries(buildShoppingList(preview.plan), prices) : null;
  const available = allowance && !ignoreAllowance ? groceryRemaining(allowance, expenses, start > today ? start : today) : null;
  const previewDate = preview ? new Date(`${preview.plan.weekOf}T12:00:00`) : null;
  previewDate?.setDate(previewDate.getDate() + previewDay);
  const previewMeals = preview && previewDate
    ? mealsForDate(preview.plan, localDateKey(previewDate), times)
    : [];

  useEffect(() => {
    if (savedProfile) ensureTarget();
  }, [ensureTarget, savedProfile, today]);

  useEffect(() => {
    setPreview(null);
    setFoodDraft(undefined);
    setProfileDraft(undefined);
    setBudget(undefined);
    setDraftPeriod(undefined);
    setSnackLimit(undefined);
    setIsGenerating(false);
    setPlanError('');
    setUseAi(false);
    setTotalsOnly(false);
    return () => request.current?.abort();
  }, [owner]);

  const profile = { ...mealSettingsFor(foodDefaults, currentProfile), maxPrepMinutes: minutes };
  const swapping = previewMeals.find((entry) => entry.id === swapId);
  const alternatives = swapping && !unresolved ? catalogSubstitutions(planningRecipes, swapping, profile)
    .filter((recipe) => !previewMeals.some((entry) => entry.recipeId === recipe.id)).slice(0, 6) : [];
  const changePreview = (meal: MealPlanEntry, recipe?: typeof alternatives[number]) => {
    setSwapId(null);
    setPreview((current) => {
      if (!current) return null;
      const replacement: MealPlanEntry | null = recipe ? {
        ...meal, name: recipe.name, recipeId: recipe.id, providerId: recipe.providerId, nutrition: recipe.nutrition,
        recipeSnapshot: recipe, imageUri: recipeImageUri(recipe), servingQuantity: 1, servingUnit: 'serving',
      } : null;
      const entries = current.plan.entries.flatMap((entry) => entry.id !== meal.id ? [entry] : replacement ? [replacement] : []);
      const plan = { ...current.plan, entries };
      const gaps = plan.targets ? planNutritionGaps(plan, plan.targets, current.days).length : 0;
      return { ...current, plan, gaps };
    });
  };

  const toggleMeal = (mealType: MealType) => setMealTypes((current) => current.includes(mealType) ? current.filter((item) => item !== mealType) : [...current, mealType]);
  const toggleMethod = (method: PreparationMethod) => setPreparationMethods((current) => current.includes(method) ? current.filter((item) => item !== method) : [...current, method]);
  const generate = async () => {
    if (isGenerating) return;
    if (!owner || !user) {
      setPlanError('Open Meals again once your account is ready.');
      return;
    }
    if (!mealTypes.length) {
      setPlanError('Choose at least one meal.');
      return;
    }
    if (amount.trim() && limitCents === null) {
      setPlanError('Enter a grocery amount from R0 to R1 000 000 or leave it blank.');
      return;
    }
    if (unresolved) {
      setPlanError(unresolved);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPlanError('');
    setIsGenerating(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const from = new Date();
      from.setDate(from.getDate() - 30);
      const recent = new Map<string, Set<string>>();
      for (const meal of user.meals) {
        if (meal.source !== 'curated' || !meal.providerId || meal.localDate < localDateKey(from)) continue;
        const dates = recent.get(meal.providerId) ?? new Set<string>();
        dates.add(meal.localDate);
        recent.set(meal.providerId, dates);
      }
      const eligible = planningRecipes.filter((recipe) => mealTypes.includes(recipe.mealType) && isRecipeAllowed(recipe, profile));
      const familiarRecipeIds = new Set(eligible
        .filter(({ providerId }) => providerId && (recent.get(providerId)?.size ?? 0) >= 2)
        .map(({ id }) => id));
      const shortlist = mealTypes.flatMap((mealType) => eligible
        .filter((recipe) => recipe.mealType === mealType)
        .sort((a, b) => Number(familiarRecipeIds.has(b.id)) - Number(familiarRecipeIds.has(a.id)) ||
          (highProtein ? b.nutrition.proteinG - a.nutrition.proteinG : a.prepMinutes + a.cookMinutes - b.prepMinutes - b.cookMinutes))
        .slice(0, 3)).slice(0, 8);
      let rankedRecipeIds: string[] | undefined;
      let note: string | undefined;
      if (useAi && shortlist.length > 1) {
        try {
          rankedRecipeIds = await rankWithMealAi(shortlist.map((recipe) => ({
            id: recipe.id, name: recipe.name, minutes: recipe.prepMinutes + recipe.cookMinutes,
            proteinGrams: recipe.nutrition.proteinG, matchingIngredients: 0,
          })), highProtein ? 'protein' : 'variety', controller.signal);
        } catch {
          note = 'AI couldn’t help this time. Your plan uses your saved preferences.';
        }
      }
      if (controller.signal.aborted || useMealsStore.getState().activeUserId !== owner) return;
      const build = (ranking?: string[]) => buildCatalogPlan({
          recipes: planningRecipes,
          profile,
          target,
          weekOf: start,
          options: { days, mealTypes, snackLimit, highProtein, preparationMethods, preparationBalance, familiarRecipeIds, rankedRecipeIds: ranking },
          history: user.planHistory,
        });
      let plan = build(rankedRecipeIds);
      let gaps = target ? planNutritionGaps(plan, target, days).length : 0;
      if (target && rankedRecipeIds?.length && gaps) {
        const standard = build();
        const standardGaps = planNutritionGaps(standard, target, days).length;
        if (standardGaps < gaps) {
          plan = standard;
          gaps = standardGaps;
          note = 'We kept the version that came closer to your targets.';
        }
      }
      if (plan.entries.length === 0) { setPlanError('No recipes fit these choices. Try changing the meals or preferences.'); return; }
      setSwapId(null);
      setPreviewDay(0);
      plan = { ...plan, entries: plan.entries.map((entry) => ({ ...entry, cookServings: servings })) };
      setPreview({ owner, plan, days, gaps, note });
    } catch {
      if (!controller.signal.aborted) setPlanError('Couldn’t build a plan. Try again.');
    } finally {
      if (!controller.signal.aborted) setIsGenerating(false);
    }
  };

  return (
    <MealScreen title="Create meal plan" scrollRef={scroll}>
      <View style={styles.period} accessibilityRole="radiogroup" accessibilityLabel="Plan length">
        <Toggle segment label="Week" selected={period === 'week'} onPress={() => setPeriod('week')} />
        <Toggle segment label="Month" selected={period === 'month'} onPress={() => setPeriod('month')} />
      </View>
      <View style={styles.dateNav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous plan period" style={styles.previewArrow}
          disabled={requestedDate <= initialDate} onPress={() => move(-1)}>
          {requestedDate > initialDate && <Icon name="chevron" size={18} />}
        </Pressable>
        <Icon name="calendar" size={18} />
        <Text style={[type.titleMd, styles.previewDate]}>
          {period === 'month' ? end.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) :
            requestedDay.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' – ' +
              end.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next plan period" style={[styles.previewArrow, styles.previewNext]} onPress={() => move(1)}>
          <Icon name="chevron" size={18} />
        </Pressable>
      </View>
      <View style={styles.group}>
        <Text style={[type.titleLg, { color: palette.primary }]}>Meals to plan</Text>
        <View style={styles.row}>{planMealTypes.map((mealType) => <Toggle key={mealType} label={mealType} selected={mealTypes.includes(mealType)} onPress={() => toggleMeal(mealType)} />)}</View>
      </View>
      {target && <View style={styles.group}>
        <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Extra snacks per day</Text>
        <View style={styles.row}>
          <Toggle label="Auto" selected={snackLimit === undefined} onPress={() => setSnackLimit(undefined)} />
          <Toggle label="Up to 1" selected={snackLimit === 1} onPress={() => setSnackLimit(1)} />
          <Toggle label="None" selected={snackLimit === 0} onPress={() => setSnackLimit(0)} />
        </View>
      </View>}
      <TrackerEditor section="meals" values={{ meals: food }} expandTimes={editTimes === '1'}
        onMealTimesLayout={editTimes === '1' ? jumpToEditor : undefined}
        onChange={({ meals }) => { if (meals) updateFood(meals); }}
        nutritionEditor={<View onLayout={editProfile === '1' ? (event) => jumpToEditor(event.nativeEvent.layout.y) : undefined}>
          <NutritionTargets targets={food.targets} targetGoal={food.targetGoal}
            editor={{ expanded: editProfile === '1', profile: currentProfile, onApply: setProfileDraft }}
            onChange={(targets, targetGoal) => updateFood({ ...food, targets, targetGoal })} />
        </View>}
      />
      {savedTarget ? <Setting label="Plan without targets" selected={totalsOnly} onPress={() => setTotalsOnly(!totalsOnly)} /> : null}
      <View style={[styles.profileSummary, { gap: spacing.sm }]}>
        <Text style={[type.titleLg, { color: palette.primary }]}>Grocery budget</Text>
        <GroceryBudgetFields amount={amount} period={budgetPeriod} setAmount={setBudget} setPeriod={setDraftPeriod} />
        {allowance && available !== null && <Text style={[type.bodyMd, { color: palette.onSurface }]}>
          {formatRand(available)} left this {allowance.period}
        </Text>}
        {allowance && <Setting label="Plan without a limit" selected={ignoreAllowance} onPress={() => setIgnoreAllowance(!ignoreAllowance)} />}
        {savedAllowance && <GoalButton label="Remove allowance" onPress={() => setBudget('')} />}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: adjustOpen }} style={styles.editProfile}
        onPress={() => setAdjustOpen(!adjustOpen)}>
        <Text style={[type.titleMd, { color: palette.primary }]}>{adjustOpen ? 'Hide options' : 'More options'}</Text>
      </Pressable>
      {adjustOpen ? <>
      <View style={styles.group}>
        <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>How do you want to cook?</Text>
        <View style={styles.methodRow}>
          <MethodToggle label="Mix it up" selected={!preparationMethods.length} onPress={() => setPreparationMethods([])} />
          {preparationChoices.map((choice) => (
            <MethodToggle
              key={choice.value}
              label={choice.label}
              selected={preparationMethods.includes(choice.value)}
              onPress={() => toggleMethod(choice.value)}
            />
          ))}
        </View>
      </View>
      {preparationMethods.length ? (
        <View style={styles.group}>
          <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>How often?</Text>
          <View style={styles.row}>
            <Toggle label="Once most days" selected={preparationBalance === 'spread'} onPress={() => setPreparationBalance('spread')} />
            <Toggle label="Most meals" selected={preparationBalance === 'mostly'} onPress={() => setPreparationBalance('mostly')} />
          </View>
        </View>
      ) : null}
      <Setting label="Prefer higher-protein recipes" selected={highProtein} onPress={() => setHighProtein((value) => !value)} />
      {mealAiAvailable() ? <Setting label="Use AI to rank meals" detail="Uses a shortlist of eligible recipes." selected={useAi} onPress={() => setUseAi(!useAi)} /> : null}
      </> : null}
      {planError ? <Text style={[type.bodySm, { color: palette.error }]}>{planError}</Text> : null}
      <GoalButton label="Save preferences" disabled={isGenerating} onPress={() => {
        if (!saveSettings()) return;
        if (router.canGoBack()) router.back();
        else router.replace(editTimes === '1' ? '/(tabs)/plan' : '/(tabs)/meals');
      }} />
      <Pressable onPress={() => void generate()} disabled={isGenerating} style={styles.generate} accessibilityRole="button" accessibilityLabel={isGenerating ? 'Building your plan' : 'Build my plan'}>
        {isGenerating ? <ActivityIndicator color={palette.onAction} /> : null}
        <Text style={[type.titleMd, { color: palette.onAction }]}>{isGenerating ? 'Building your plan…' : 'Build my plan'}</Text>
      </Pressable>
      {preview && previewDate ? <ActionSheet visible title={period === 'month' ? 'Review monthly plan' : 'Review weekly plan'} onClose={() => { setSwapId(null); setPreview(null); }}>
        <Text style={[type.bodyMd, { color: palette.onSurface }]}>
          {preview.plan.entries.length === 1 ? '1 meal' : preview.plan.entries.length + ' meals and snacks'}
          {preview.plan.targets
            ? ` · ${preview.days - preview.gaps} of ${preview.days} days meet your targets`
            : ''}
        </Text>
        {preview.plan.entries.length === 1 && <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>Keep at least one meal or close the preview to start again.</Text>}
        {preview.gaps ? <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>You can save this and adjust the days with gaps.</Text> : null}
        {estimate && <View style={styles.profileSummary}>
          <Text style={[type.titleMd, { color: palette.primary }]}>Groceries</Text>
          {estimate.missing && !estimate.knownCents ? null : <Text style={[type.headlineMd, { color: palette.primary }]}>
            {formatRand(estimate.knownCents)} {estimate.missing ? 'in priced items' : 'estimated'}
          </Text>}
          {available != null && <Text style={[type.bodyMd, { color: palette.primary }]}>{formatRand(available)} available this {allowance?.period}</Text>}
          {estimate.missing > 0 && <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
            {estimate.missing} {estimate.missing === 1 ? 'item needs' : 'items need'} pack prices in the shopping list.
          </Text>}
        </View>}
        {preview.note ? <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>{preview.note}</Text> : null}
        <View style={styles.previewDay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous plan day" disabled={previewDay === 0}
            style={[styles.previewArrow, previewDay === 0 && styles.disabled]} onPress={() => { setSwapId(null); setPreviewDay((day) => Math.max(0, day - 1)); }}>
            <Icon name="back" size={18} />
          </Pressable>
          <Text accessibilityLiveRegion="polite" style={[type.titleMd, styles.previewDate]}>{previewDayFormat.format(previewDate)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Next plan day" disabled={previewDay === preview.days - 1}
            style={[styles.previewArrow, styles.previewNext, previewDay === preview.days - 1 && styles.disabled]} onPress={() => { setSwapId(null); setPreviewDay((day) => Math.min(preview.days - 1, day + 1)); }}>
            <Icon name="back" size={18} />
          </Pressable>
        </View>
        <View style={styles.previewMeals}>
          {previewMeals.map((meal) => (
            <PlannedMealRow key={meal.id} entry={meal}
              detail={meal.mealType[0].toUpperCase() + meal.mealType.slice(1) + ' · ' + plannedTime(meal.mealType, times)}
              disabled={preview.plan.entries.length === 1}
              onSwap={() => setSwapId(swapId === meal.id ? null : meal.id)}
              onRemove={() => changePreview(meal)}
            />
          ))}
          {swapping && <View style={styles.profileSummary}>
            <Text style={[type.titleMd, { color: palette.primary }]}>Swap {swapping.name}</Text>
            {alternatives.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button"
              style={styles.alternative} onPress={() => changePreview(swapping, recipe)}>
              <Text style={[type.titleMd, { flex: 1, color: palette.primary }]}>{recipe.name}</Text>
              <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>{Math.round(recipe.nutrition.calories)} kcal</Text>
            </Pressable>)}
            {!alternatives.length && <Text style={type.bodyMd}>No other recipes fit these preferences.</Text>}
          </View>}
          {previewMeals.length === 0 ? <Text style={[type.bodyMd, { color: palette.onSurfaceVariant }]}>No meals planned for this day.</Text> : null}
        </View>
        <Pressable style={styles.generate} accessibilityRole="button" disabled={!preview.plan.entries.length} onPress={() => {
          if (useMealsStore.getState().activeUserId !== preview.owner) return;
          if (!saveSettings()) return;
          replacePlans([preview.plan]);
          router.replace({ pathname: '/(tabs)/meals', params: { mode: 'plan', selectedDate: localDateKey(previewDate) } });
        }}><Text style={[type.titleLg, { color: palette.onAction }]}>{period === 'month' ? 'Save monthly plan' : 'Save weekly plan'}</Text></Pressable>
      </ActionSheet> : null}
    </MealScreen>
  );
}

function Toggle({ label, selected, onPress, segment = false }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  segment?: boolean;
}) {
  const activeColor = segment ? palette.onAction : palette.onPrimary;
  return <Pressable onPress={onPress} style={[styles.toggle, selected && (segment ? styles.periodSelected : styles.selected)]}
    accessibilityRole={segment ? 'radio' : 'checkbox'}
    accessibilityState={segment ? { selected } : { checked: selected }}>
    <Text style={[segment ? type.titleMd : type.labelSm, { color: selected ? activeColor : palette.onSurfaceVariant }]}>{label}</Text>
  </Pressable>;
}

function MethodToggle({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.methodToggle, selected && styles.selected]} accessibilityRole="radio" accessibilityState={{ selected }}><Text style={[type.labelSm, { color: selected ? palette.onPrimary : palette.onSurfaceVariant }]}>{label}</Text></Pressable>;
}

function Setting({ label, detail, selected, onPress }: { label: string; detail?: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.setting} accessibilityRole="switch" accessibilityState={{ checked: selected }}><View style={{ flex: 1 }}><Text style={[type.titleMd, { color: palette.onSurface }]}>{label}</Text>{detail ? <Text style={[type.bodySm, { color: palette.onSurfaceVariant, marginTop: 2 }]}>{detail}</Text> : null}</View><View style={[styles.switch, selected && styles.switchOn]}><View style={[styles.knob, selected && styles.knobOn]} /></View></Pressable>;
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', backgroundColor: palette.surfaceContainer, borderRadius: radii.md },
  dateNav: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: palette.surfaceContainer, borderRadius: radii.md },
  group: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  methodToggle: { width: '48%', minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm, backgroundColor: palette.surfaceContainer, borderRadius: radii.sm },
  toggle: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainer, borderRadius: radii.sm },
  periodSelected: { backgroundColor: palette.action },
  selected: { backgroundColor: palette.primary },
  setting: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: palette.surfaceContainer, borderRadius: radii.sm, padding: spacing.md },
  switch: { width: 46, height: 26, borderRadius: 13, backgroundColor: palette.surfaceContainerHighest, padding: 3 },
  switchOn: { backgroundColor: palette.primary },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: palette.onSurfaceVariant },
  knobOn: { alignSelf: 'flex-end', backgroundColor: palette.onPrimary },
  profileSummary: { backgroundColor: palette.surfaceContainerLow, borderRadius: radii.sm, padding: spacing.md },
  alternative: { minHeight: 48, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  previewDay: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  previewArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainer, borderRadius: radii.sm },
  previewNext: { transform: [{ rotate: '180deg' }] },
  previewDate: { flex: 1, textAlign: 'center', color: palette.onSurface },
  disabled: { opacity: 0.4 },
  previewMeals: { gap: spacing.sm },
  editProfile: { minHeight: 38, alignSelf: 'flex-start', justifyContent: 'center', marginTop: spacing.xs },
  generate: { minHeight: 50, flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.action, borderRadius: radii.md },
});
