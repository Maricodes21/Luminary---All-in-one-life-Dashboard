import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { PlannedMealRow } from '@/components/meals/PlannedMealRow';
import { shiftDay } from '@/lib/growth';
import { MealTimesEditor } from '@/components/onboarding/MealTimesEditor';
import { mealsForDate, plannedTime } from '@/lib/meals/planPresentation';
import { estimateGroceries, formatRand, groceryRemaining } from '@/lib/groceryBudget';
import { useProductionStore } from '@/stores/useProductionStore';
import { shoppingPrices, buildShoppingList } from '@/lib/meals/shoppingList';
import { dailyGoalsFor, emptyFood, mealSettingsFor, unresolvedFoodExclusion } from '@/lib/trackerPreferences';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';
import { MealScreen } from '@/components/meals/MealScreen';
import { ActionSheet } from '@/components/ui/ActionSheet';
import { Icon } from '@/components/ui/Icon';
import { recipeImageUri } from '@/lib/meals/recipeImages';
import { planningRecipes, type PreparationMethod } from '@/lib/meals/catalog';
import { localDateKey } from '@/lib/meals/dates';
import { mealAiAvailable, rankWithMealAi } from '@/lib/meals/localMealAi';
import { buildCatalogPlan, catalogSubstitutions, isRecipeAllowed, planNutritionGaps, type PreparationBalance } from '@/lib/meals/recommendations';
import type { MealPlan, MealPlanEntry, MealType } from '@/lib/meals/types';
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
  const { date } = useLocalSearchParams<{ date?: string }>();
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
  const allowance = useProductionStore((state) => state.groceryAllowance);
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
  const foodDefaults = useTrackerPreferences((state) => state.values.meals);
  const [portions, setPortions] = useState<number>();
  const [prep, setPrep] = useState<number>();
  const servings = portions ?? foodDefaults?.servings ?? 1;
  const minutes = prep ?? (foodDefaults && !foodDefaults.timesOnly ? foodDefaults.minutes : savedProfile?.maxPrepMinutes ?? 60);
  const end = shiftDay(new Date(start + 'T12:00:00'), days - 1);
  const move = (step: number) => {
    const next = new Date(start + 'T12:00:00');
    if (period === 'month') next.setMonth(next.getMonth() + step);
    else next.setDate(next.getDate() + step * 7);
    const key = localDateKey(next);
    setRequestedDate(key < initialDate ? initialDate : key);
  };
  const [editedTimes, setEditedTimes] = useState<typeof emptyFood.mealTimes | null>(null);
  const times = editedTimes === null ? foodDefaults?.mealTimes : editedTimes;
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
    setSwapId(null);
    setPortions(undefined);
    setPrep(undefined);
    setEditedTimes(null);
    setSnackLimit(undefined);
    setIsGenerating(false);
    setPlanError('');
    setUseAi(false);
    setTotalsOnly(false);
    return () => request.current?.abort();
  }, [owner]);

  const profile = { ...mealSettingsFor(foodDefaults, savedProfile), maxPrepMinutes: minutes };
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
    <MealScreen title="Create meal plan">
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
      <View style={styles.group}>
        <Text style={[type.titleLg, { color: palette.primary }]}>Dietary preferences</Text>
        <View style={styles.methodRow}>
          {foodDefaults?.diet.map((item) => <Text key={item} style={[type.labelMd, styles.chip]}>{item}</Text>)}
          <Pressable style={styles.preference} accessibilityRole="button" onPress={() => router.push('/tracker-preferences?section=meals')}>
            <Text style={[type.titleSm, { color: palette.primary }]}>＋ Add preference</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.row}>
        {([['Servings per recipe', servings, setPortions, 1, 12, 1], ['Max prep time', minutes, setPrep, 5, 240, 5]] as const)
          .map(([name, value, set, min, max, step]) => <View key={name} style={{ flex: 1 }}>
            <Text style={[type.titleSm, { color: palette.primary }]}>{name}</Text>
            <View style={styles.counter}>
              <Pressable accessibilityRole="button" accessibilityLabel={'Decrease ' + name} disabled={value <= min}
                style={styles.sign} onPress={() => set(Math.max(min, value - step))}><Text style={type.titleLg}>−</Text></Pressable>
              <Text style={[type.titleMd, { color: palette.primary }]}>{value}{step === 5 ? ' min' : ''}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={'Increase ' + name} disabled={value >= max}
                style={styles.sign} onPress={() => set(Math.min(max, value + step))}><Icon name="plus" size={16} /></Pressable>
            </View>
          </View>)}
      </View>
      <MealTimesEditor times={times} onChange={setEditedTimes} />
      {editedTimes !== null && <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]}>
        Meal times update when you save the plan.
      </Text>}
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
      <View style={styles.profileSummary}>
        <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Your settings</Text>
        <Text style={[type.bodyMd, { color: palette.onSurface, marginTop: spacing.xs }]}>{target?.calories ? `${target.calories} calories a day` : target ? 'Use your selected nutrient goals' : 'Show nutrition totals'}</Text>
        {savedTarget ? (
          <Setting label="Plan without targets" selected={totalsOnly} onPress={() => setTotalsOnly(!totalsOnly)} />
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/tracker-preferences', params: { section: 'meals' } })} style={styles.editProfile}><Text style={[type.titleMd, { color: palette.primary }]}>Edit preferences</Text></Pressable>
      </View>
      <View style={styles.profileSummary}>
        <Text style={[type.labelMd, { color: palette.onSurfaceVariant }]}>Grocery budget</Text>
        <Text style={[type.bodyMd, { color: palette.onSurface }]}>
          {available == null ? 'Plan without a grocery limit' : formatRand(available) + ' left this ' + allowance?.period}
        </Text>
        <Pressable accessibilityRole="button" style={styles.editProfile} onPress={() => router.push('/grocery-budget')}>
          <Text style={[type.titleMd, { color: palette.primary }]}>{allowance ? 'Change grocery allowance' : 'Set grocery allowance'}</Text>
        </Pressable>
        {allowance ? <Setting label="Plan without a limit" selected={ignoreAllowance} onPress={() => setIgnoreAllowance(!ignoreAllowance)} /> : null}
      </View>
      {planError ? <Text style={[type.bodySm, { color: palette.error }]}>{planError}</Text> : null}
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
          if (editedTimes !== null) {
            const settings = useTrackerPreferences.getState();
            settings.apply({ meals: { ...(settings.values.meals ?? { ...emptyFood, timesOnly: true }), mealTimes: editedTimes } });
          }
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
  counter: { marginTop: 5, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' },
  sign: { width: 36, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: radii.sm, backgroundColor: palette.surfaceContainer },
  preference: { minHeight: 44, borderWidth: 1, borderColor: palette.primary, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radii.sm },
  chip: { color: palette.primary, backgroundColor: palette.surfaceContainer, padding: 12, borderRadius: radii.md },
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
