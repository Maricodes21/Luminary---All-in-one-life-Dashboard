import { ingredientMatchesAvoidance, ingredientMatchesCustomAvoidance } from './allergens';
import type { CatalogRecipe, CompleteNutrition, PreparationMethod } from './catalog';
import { localDateKey, mealWindowFor } from './dates';
import { calculateMealTotals } from './totals';
import { makeUuid } from './state';
import { recipeImageUri } from './recipeImages';
import type {
  DailyNutritionTarget,
  MealLogRecord,
  MealPlan,
  MealPlanEntry,
  MealPlanHistoryEntry,
  MealPlanTargets,
  MealPreferences,
  MealType,
  NutritionProfile,
} from './types';

type RecommendationInput = {
  recipes: readonly CatalogRecipe[];
  profile: NutritionProfile;
  target: DailyNutritionTarget;
  meals: MealLogRecord[];
  now: Date;
  recentRecipeIds?: string[];
};

export type MealRecommendation = {
  primary: CatalogRecipe | null;
  snack: CatalogRecipe | null;
  candidates: CatalogRecipe[];
  rationale: string;
};

export function recommendForNow({
  recipes,
  profile,
  target,
  meals,
  now,
  recentRecipeIds = [],
}: RecommendationInput): MealRecommendation {
  const totals = calculateMealTotals(meals);
  const remainingCalories = target.calories - totals.calories;
  const mealType = mealWindowFor(now);
  const loggedRecipeIdentities = new Set(
    meals.map(recipeIdentityForMeal).filter((identity): identity is string => identity !== null),
  );
  const valid = recipes
    .filter((recipe) => recipe.mealType === mealType)
    .filter((recipe) => isRecommendationCandidate(recipe, profile, loggedRecipeIdentities))
    .filter((recipe) => recipe.nutrition.calories <= remainingCalories)
    .sort(
      (left, right) =>
        scoreRecipe(right, profile, target, totals.proteinG, remainingCalories, recentRecipeIds) -
        scoreRecipe(left, profile, target, totals.proteinG, remainingCalories, recentRecipeIds),
    );
  const primary = valid[0] ?? null;
  const afterPrimary = remainingCalories - (primary?.nutrition.calories ?? 0);
  const snack =
    mealType === 'snack' || afterPrimary < 120
      ? null
      : (recipes
          .filter(
            (recipe) => recipe.mealType === 'snack' && recipe.nutrition.calories <= afterPrimary,
          )
          .filter((recipe) => isRecommendationCandidate(recipe, profile, loggedRecipeIdentities))
          .sort((left, right) => right.nutrition.proteinG - left.nutrition.proteinG)[0] ?? null);
  const currentLogged = meals.some((meal) => meal.mealType === mealType);
  const rationale = !primary
    ? remainingCalories <= 0
      ? 'Your calorie target is already covered for today.'
      : `Nothing verified fits the remaining ${Math.max(0, Math.round(remainingCalories))} calories and your preferences.`
    : currentLogged
      ? `${primary.name} adds ${primary.nutrition.proteinG}g protein and stays inside the ${Math.round(remainingCalories)} calories remaining.`
      : `No ${mealType} is logged yet. ${primary.name} fits the time, preferences, and calories remaining.`;

  return { primary, snack, candidates: valid.slice(0, 8), rationale };
}

export type PreparationBalance = 'spread' | 'mostly';

type PlanningPreferences = MealPreferences & Partial<Pick<NutritionProfile, 'goal'>>;

function hasCompleteTargets(target: MealPlanTargets | null): target is CompleteNutrition {
  return target?.calories != null && target.calories > 0 &&
    target.proteinG != null && target.proteinG > 0 &&
    target.carbsG != null && target.carbsG > 0 &&
    target.fatG != null && target.fatG > 0;
}

type PlanOptions = {
  days: number;
  mealTypes: MealType[];
  /** Kept for older callers; nutrition-balancing snacks are now automatic. */
  includeSnack?: boolean;
  snackLimit?: 0 | 1;
  highProtein?: boolean;
  preparationMethods?: PreparationMethod[];
  preparationBalance?: PreparationBalance;
  familiarRecipeIds?: ReadonlySet<string>;
  rankedRecipeIds?: readonly string[];
};

export function buildCatalogPlan({
  recipes,
  profile = {},
  target = null,
  weekOf,
  options,
  history = [],
}: {
  recipes: readonly CatalogRecipe[];
  profile?: PlanningPreferences;
  target?: MealPlanTargets | null;
  weekOf: string;
  options: PlanOptions;
  history?: readonly MealPlanHistoryEntry[];
}): MealPlan {
  const entries: MealPlanEntry[] = [];
  const used = new Map<string, number>();
  const methodUse = new Map<PreparationMethod, number>();
  const familyUse = new Map<string, number>();
  const familyLastDay = new Map<string, number>();
  const mealTypes = [...options.mealTypes];
  const preferredMethods = options.preparationMethods ?? [];
  const balance = options.preparationBalance ?? 'spread';
  const historyByRecipe = summarizeHistory(history, weekOf);
  const rankedRecipeIds = options.rankedRecipeIds ?? [];
  const featuredOffset = stablePlanIndex(`${weekOf}:featured`) % Math.max(1, mealTypes.length);
  const methodOffset = stablePlanIndex(`${weekOf}:method`) % Math.max(1, preferredMethods.length);
  const completeTarget = hasCompleteTargets(target) ? target : null;
  // Larger daily goals may need more than 1.5 portions per main meal.
  // Keep the same upper bound when ranking recipes and sizing the actual plate.
  const maxMainServings = 2.25;
  const projectedMainServings = completeTarget
    ? Math.min(maxMainServings, Math.max(1, completeTarget.calories / 2300))
    : 1;

  for (let dayIndex = 0; dayIndex < Math.max(1, Math.min(31, options.days)); dayIndex += 1) {
    const localDate = addDays(weekOf, dayIndex);
    let caloriesUsed = 0;
    let proteinUsed = 0;
    let carbsUsed = 0;
    let fatUsed = 0;
    for (const [mealIndex, mealType] of mealTypes.entries()) {
      const desiredMethod = preferredMethods.length
        ? preferredMethods[(dayIndex + methodOffset) % preferredMethods.length]
        : null;
      const shouldFeatureMethod =
        !!desiredMethod &&
        (balance === 'mostly' || mealIndex === (dayIndex + featuredOffset) % mealTypes.length);
      const allowed = recipes
        .filter((recipe) => recipe.mealType === mealType && isRecipeAllowed(recipe, profile))
        .filter((recipe) => target?.calories == null || caloriesUsed + recipe.nutrition.calories <= target.calories);
      const desiredMatches = shouldFeatureMethod
        ? allowed.filter((recipe) => recipe.preparationMethods.includes(desiredMethod))
        : [];
      const selectedPool = desiredMatches.length
        ? desiredMatches
        : shouldFeatureMethod
          ? allowed.filter((recipe) =>
              recipe.preparationMethods.some((method) => preferredMethods.includes(method)),
            )
          : allowed;
      const scoreContext: CandidateScoreContext = {
        used,
        methodUse,
        familyUse,
        familyLastDay,
        historyByRecipe,
        familiarRecipeIds: options.familiarRecipeIds,
        rankedRecipeIds,
        dayIndex,
        targets: {
          calories: target?.calories == null ? undefined : target.calories / projectedMainServings,
          proteinG: target?.proteinG == null ? undefined : target.proteinG / projectedMainServings,
          carbsG: target?.carbsG == null ? undefined : target.carbsG / projectedMainServings,
          fatG: target?.fatG == null ? undefined : target.fatG / projectedMainServings,
        },
        caloriesUsed,
        proteinUsed,
        carbsUsed,
        fatUsed,
        remainingSlots: mealTypes.length - mealIndex,
        highProtein: !!options.highProtein,
        goal: target ? profile.goal : undefined,
        preferredMethods,
        avoidPreferredMethod: balance === 'spread' && !shouldFeatureMethod,
        seed: `${weekOf}:${localDate}:${mealType}`,
      };
      const candidates = selectedPool.sort(
        (left, right) => planCandidateScore(left, scoreContext) - planCandidateScore(right, scoreContext),
      );
      const recipe = candidates[0];
      if (!recipe) continue;
      entries.push(recipeToPlanEntry(recipe, localDate));
      caloriesUsed += recipe.nutrition.calories;
      proteinUsed += recipe.nutrition.proteinG;
      carbsUsed += recipe.nutrition.carbsG;
      fatUsed += recipe.nutrition.fatG;
      used.set(recipe.id, (used.get(recipe.id) ?? 0) + 1);
      for (const method of recipe.preparationMethods)
        methodUse.set(method, (methodUse.get(method) ?? 0) + 1);
      const family = recipeFamily(recipe);
      familyUse.set(family, (familyUse.get(family) ?? 0) + 1);
      familyLastDay.set(family, dayIndex);
    }
    if (!completeTarget) continue;
    const baseServings = Math.min(
      maxMainServings,
      Math.max(1, Math.round(((completeTarget.calories - Math.min(650, completeTarget.calories * 0.23)) / Math.max(1, caloriesUsed)) * 4) / 4),
    );
    if (baseServings > 1) {
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        if (entry.localDate !== localDate || !entry.nutrition) continue;
        entries[index] = {
          ...entry,
          servingQuantity: baseServings,
          nutrition: scaleNutrition(entry.nutrition as CompleteNutrition, baseServings),
        };
      }
    }
    if (options.snackLimit === 0) continue;
    let dayEntries = entries.filter((entry) => entry.localDate === localDate);
    let additions = completeDayNutrition(
      dayEntries,
      recipes,
      profile,
      completeTarget,
      used,
      historyByRecipe,
      localDate,
    );
    if (!planDayMeetsTarget(
      [...dayEntries, ...additions.map((item) => recipeToPlanEntry(item.recipe, localDate, item.servings, 'snack'))],
      completeTarget,
    )) {
      const repaired = repairDayNutrition(dayEntries, recipes, profile, completeTarget, used, historyByRecipe, localDate);
      if (repaired) {
        for (const entry of dayEntries) {
          if (entry.recipeId) used.set(entry.recipeId, Math.max(0, (used.get(entry.recipeId) ?? 1) - 1));
        }
        for (const entry of repaired.entries) {
          if (entry.recipeId) used.set(entry.recipeId, (used.get(entry.recipeId) ?? 0) + 1);
        }
        entries.splice(entries.length - dayEntries.length, dayEntries.length, ...repaired.entries);
        dayEntries = repaired.entries;
        additions = repaired.additions;
      }
    }
    for (const addition of additions.slice(0, options.snackLimit)) {
      entries.push(recipeToPlanEntry(addition.recipe, localDate, addition.servings, 'snack'));
      used.set(addition.recipe.id, (used.get(addition.recipe.id) ?? 0) + 1);
    }
  }

  return {
    id: makeUuid(),
    weekOf,
    periodDays: Math.max(1, Math.min(31, options.days)),
    title: planTitle(options.highProtein, preferredMethods),
    targets: target ? {
      calories: target.calories,
      proteinG: target.proteinG,
      carbsG: target.carbsG,
      fatG: target.fatG,
    } : null,
    entries,
    createdAt: new Date().toISOString(),
  };
}

function repairDayNutrition(
  dayEntries: readonly MealPlanEntry[],
  recipes: readonly CatalogRecipe[],
  profile: MealPreferences,
  target: CompleteNutrition,
  used: ReadonlyMap<string, number>,
  historyByRecipe: ReadonlyMap<string, { count: number; daysAgo: number }>,
  localDate: string,
): { entries: MealPlanEntry[]; additions: PlannedAddition[] } | null {
  const existingIds = new Set(dayEntries.map((entry) => entry.recipeId));
  const totals = planDayTotals(dayEntries);
  const macroKeys: (keyof CompleteNutrition)[] = ['carbsG', 'proteinG', 'fatG'];
  const missingMacro = macroKeys.sort(
    (left, right) =>
      (target[right] - totals[right]) / target[right] -
      (target[left] - totals[left]) / target[left],
  )[0];
  for (const allowRepeated of [false, true]) {
    for (const original of dayEntries) {
      const alternatives = recipes
        .filter((recipe) =>
          recipe.mealType === original.mealType &&
          !existingIds.has(recipe.id) &&
          isRecipeAllowed(recipe, profile) &&
          (allowRepeated || !used.get(recipe.id)),
        )
        .sort((left, right) => right.nutrition[missingMacro] - left.nutrition[missingMacro]);
      for (const recipe of alternatives) {
        const entries = dayEntries.map((entry) =>
          entry.id === original.id
            ? recipeToPlanEntry(recipe, localDate, original.servingQuantity, original.mealType)
            : entry,
        );
        const additions = completeDayNutrition(entries, recipes, profile, target, used, historyByRecipe, localDate);
        const completed = [
          ...entries,
          ...additions.map((item) => recipeToPlanEntry(item.recipe, localDate, item.servings, 'snack')),
        ];
        if (planDayMeetsTarget(completed, target)) return { entries, additions };
      }
    }
  }
  // A high energy target may need more than one swap. Prioritise
  // the limiting nutrient per calorie so there is room for the other macros.
  const balanced = dayEntries.map((entry) => {
    const best = recipes
      .filter((recipe) => recipe.mealType === entry.mealType && isRecipeAllowed(recipe, profile))
      .sort((a, b) => b.nutrition[missingMacro] / b.nutrition.calories - a.nutrition[missingMacro] / a.nutrition.calories)[0];
    return best ? recipeToPlanEntry(best, localDate, entry.servingQuantity, entry.mealType) : entry;
  });
  const additions = completeDayNutrition(balanced, recipes, profile, target, used, historyByRecipe, localDate);
  return additions.length || planDayMeetsTarget(balanced, target) ? { entries: balanced, additions } : null;
}

type PlannedAddition = { recipe: CatalogRecipe; servings: number };
type DayTotals = CompleteNutrition;

const supplementServings = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function planDayTotals(entries: readonly MealPlanEntry[]): DayTotals {
  return entries.reduce(
    (totals, entry) => ({
      calories: totals.calories + (entry.nutrition?.calories ?? 0),
      proteinG: totals.proteinG + (entry.nutrition?.proteinG ?? 0),
      carbsG: totals.carbsG + (entry.nutrition?.carbsG ?? 0),
      fatG: totals.fatG + (entry.nutrition?.fatG ?? 0),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
}

export function planDayMeetsTarget(entries: readonly MealPlanEntry[], target: MealPlanTargets) {
  const totals = planDayTotals(entries);
  return (
    (target.calories == null ||
      (totals.calories >= target.calories && totals.calories <= Math.ceil(target.calories * 1.05))) &&
    (target.proteinG == null || totals.proteinG >= target.proteinG) &&
    (target.carbsG == null || totals.carbsG >= target.carbsG) &&
    (target.fatG == null || totals.fatG >= target.fatG)
  );
}

export function planNutritionGaps(plan: MealPlan, target: MealPlanTargets, days: number) {
  return Array.from({ length: days }, (_, index) => addDays(plan.weekOf, index)).filter(
    (localDate) =>
      !planDayMeetsTarget(
        plan.entries.filter((entry) => entry.localDate === localDate),
        target,
      ),
  );
}

function completeDayNutrition(
  dayEntries: readonly MealPlanEntry[],
  recipes: readonly CatalogRecipe[],
  profile: MealPreferences,
  target: CompleteNutrition,
  used: ReadonlyMap<string, number>,
  historyByRecipe: ReadonlyMap<string, { count: number; daysAgo: number }>,
  localDate: string,
): PlannedAddition[] {
  if (planDayMeetsTarget(dayEntries, target)) return [];
  const supplements = recipes.filter(
    (recipe) =>
      (recipe.mealType === 'snack' || /smoothie|shake/i.test(recipe.name)) &&
      isRecipeAllowed(recipe, profile),
  );
  type Candidate = { additions: PlannedAddition[]; totals: DayTotals; score: number };
  const initialTotals = planDayTotals(dayEntries);
  const existingIds = new Set(dayEntries.map((entry) => entry.recipeId));

  for (const allowRepeated of [false, true]) {
    let frontier: Candidate[] = [{ additions: [], totals: initialTotals, score: 0 }];
    for (let depth = 0; depth < 4; depth += 1) {
      const next: Candidate[] = [];
      const complete: Candidate[] = [];
      for (const state of frontier) {
        for (const recipe of supplements) {
          if (existingIds.has(recipe.id) || state.additions.some((item) => item.recipe.id === recipe.id)) continue;
          if (!allowRepeated && used.get(recipe.id)) continue;
          for (const servings of supplementServings) {
            const nutrition = scaleNutrition(recipe.nutrition, servings);
            const totals = addNutrition(state.totals, nutrition);
            if (totals.calories > Math.ceil(target.calories * 1.05)) continue;
            const additions = [...state.additions, { recipe, servings }];
            const score = nutritionGapScore(totals, target) +
              (used.get(recipe.id) ?? 0) * 0.4 +
              (historyByRecipe.get(recipe.id)?.count ?? 0) * 0.12 +
              additions.length * 0.02 +
              stablePlanIndex(`${localDate}:${recipe.id}`) / 1_000_000_000_000;
            const candidate = { additions, totals, score };
            if (totalsMeetTarget(totals, target)) complete.push(candidate);
            else next.push(candidate);
          }
        }
      }
      if (complete.length) {
        complete.sort((left, right) => left.score - right.score);
        return complete[0].additions;
      }
      next.sort((left, right) => left.score - right.score);
      frontier = next.slice(0, 80);
      if (!frontier.length) break;
    }
  }
  return [];
}

function totalsMeetTarget(totals: DayTotals, target: CompleteNutrition) {
  return totals.calories >= target.calories && totals.proteinG >= target.proteinG &&
    totals.carbsG >= target.carbsG && totals.fatG >= target.fatG;
}

function nutritionGapScore(totals: DayTotals, target: CompleteNutrition) {
  return (
    10 * Math.max(0, target.calories - totals.calories) / target.calories +
    7 * Math.max(0, target.proteinG - totals.proteinG) / target.proteinG +
    4 * Math.max(0, target.carbsG - totals.carbsG) / target.carbsG +
    4 * Math.max(0, target.fatG - totals.fatG) / target.fatG +
    2 * Math.max(0, totals.calories - target.calories) / target.calories +
    Math.max(0, totals.proteinG - target.proteinG) / target.proteinG +
    Math.max(0, totals.carbsG - target.carbsG) / target.carbsG +
    Math.max(0, totals.fatG - target.fatG) / target.fatG
  );
}

function addNutrition(left: DayTotals, right: DayTotals): DayTotals {
  return {
    calories: left.calories + right.calories,
    proteinG: left.proteinG + right.proteinG,
    carbsG: left.carbsG + right.carbsG,
    fatG: left.fatG + right.fatG,
  };
}

function scaleNutrition(nutrition: CompleteNutrition, servings: number): CompleteNutrition {
  return {
    calories: Math.round(nutrition.calories * servings),
    proteinG: Math.round(nutrition.proteinG * servings),
    carbsG: Math.round(nutrition.carbsG * servings),
    fatG: Math.round(nutrition.fatG * servings),
  };
}

export function catalogSubstitutions(
  recipes: readonly CatalogRecipe[],
  entry: MealPlanEntry,
  profile: MealPreferences,
): CatalogRecipe[] {
  return recipes
    .filter(
      (recipe) =>
        recipe.id !== entry.recipeId &&
        recipe.mealType === entry.mealType &&
        isRecipeAllowed(recipe, profile),
    )
    .sort((left, right) => {
      const originalCalories = entry.nutrition?.calories ?? 0;
      return (
        Math.abs(left.nutrition.calories - originalCalories) -
        Math.abs(right.nutrition.calories - originalCalories)
      );
    });
}

export function isRecipeAllowed(
  recipe: CatalogRecipe,
  profile: MealPreferences,
): boolean {
  const preferences = profile.dietaryPreferences ?? [];
  if (
    preferences.length &&
    !preferences.every((preference) => recipe.dietaryTags.includes(preference))
  )
    return false;
  const allergies = profile.foodAllergies ?? [];
  const dislikes = profile.dislikedIngredients ?? [];
  if (
    recipe.ingredients.some((ingredient) => ingredientMatchesAvoidance(ingredient.name, allergies))
  )
    return false;
  if (
    recipe.ingredients.some((ingredient) =>
      ingredientMatchesCustomAvoidance(ingredient.name, dislikes),
    )
  )
    return false;
  const timeAgainstLimit = recipe.preparationMethods.includes('slow-cooker')
    ? recipe.prepMinutes
    : recipe.prepMinutes + recipe.cookMinutes;
  return timeAgainstLimit <= (profile.maxPrepMinutes ?? 60);
}

type CandidateScoreContext = {
  used: ReadonlyMap<string, number>;
  methodUse: ReadonlyMap<PreparationMethod, number>;
  familyUse: ReadonlyMap<string, number>;
  familyLastDay: ReadonlyMap<string, number>;
  historyByRecipe: ReadonlyMap<string, { count: number; daysAgo: number }>;
  familiarRecipeIds?: ReadonlySet<string>;
  rankedRecipeIds: readonly string[];
  dayIndex: number;
  targets: MealPlanTargets;
  caloriesUsed: number;
  proteinUsed: number;
  carbsUsed: number;
  fatUsed: number;
  remainingSlots: number;
  highProtein: boolean;
  goal: NutritionProfile['goal'] | undefined;
  preferredMethods: PreparationMethod[];
  avoidPreferredMethod: boolean;
  seed: string;
};

function planCandidateScore(recipe: CatalogRecipe, context: CandidateScoreContext) {
  const history = context.historyByRecipe.get(recipe.id);
  const family = recipeFamily(recipe);
  const lastFamilyDay = context.familyLastDay.get(family);
  const currentWeekPenalty = (context.used.get(recipe.id) ?? 0) * 20_000;
  const historyPenalty = history
    ? history.count * 700 + Math.max(0, 15 - history.daysAgo) * 450
    : 0;
  const familyPenalty =
    (context.familyUse.get(family) ?? 0) * 65 +
    (lastFamilyDay != null && context.dayIndex - lastFamilyDay <= 1 ? 500 : 0);
  const methodVarietyPenalty =
    Math.min(...recipe.preparationMethods.map((method) => context.methodUse.get(method) ?? 0)) * 18;
  const unwantedMethodPenalty =
    context.avoidPreferredMethod &&
    recipe.preparationMethods.some((method) => context.preferredMethods.includes(method))
      ? 650
      : 0;
  const remainingPerSlot = (target: number, used: number) =>
    Math.max(0, target - used) / Math.max(1, context.remainingSlots);
  const { calories, proteinG, carbsG, fatG } = context.targets;
  let nutritionPenalty = 0;
  if (calories != null) {
    const desired = remainingPerSlot(calories, context.caloriesUsed);
    nutritionPenalty += Math.abs(desired - recipe.nutrition.calories) / 3;
    nutritionPenalty += Math.max(0, desired * 0.75 - recipe.nutrition.calories) * 10;
  }
  if (proteinG != null) {
    const difference = recipe.nutrition.proteinG - remainingPerSlot(proteinG, context.proteinUsed);
    nutritionPenalty += difference < 0 ? Math.abs(difference) * 24 : difference * 8;
  }
  if (carbsG != null) {
    const difference = recipe.nutrition.carbsG - remainingPerSlot(carbsG, context.carbsUsed);
    nutritionPenalty += difference < 0 ? Math.abs(difference) * 45 : difference * 2;
  }
  if (fatG != null) {
    const difference = recipe.nutrition.fatG - remainingPerSlot(fatG, context.fatUsed);
    nutritionPenalty += difference > 0 ? difference * 16 : Math.abs(difference) * 2;
  }
  const proteinBoost = context.highProtein ? recipe.nutrition.proteinG * -18 : 0;
  const goalFitBoost = recipeGoalFit(recipe, context.goal, context.highProtein) * -12;
  const rank = context.rankedRecipeIds.indexOf(recipe.id);
  const personalBoost = (context.familiarRecipeIds?.has(recipe.id) ? 200 : 0) +
    (rank < 0 ? 0 : (context.rankedRecipeIds.length - rank) * 30);
  return (
    currentWeekPenalty +
    historyPenalty +
    familyPenalty +
    methodVarietyPenalty +
    unwantedMethodPenalty +
    nutritionPenalty +
    proteinBoost +
    goalFitBoost - personalBoost +
    stablePlanIndex(`${context.seed}:${recipe.id}`) / 1_000_000_000
  );
}

function summarizeHistory(history: readonly MealPlanHistoryEntry[], weekOf: string) {
  const result = new Map<string, { count: number; daysAgo: number }>();
  for (const item of history) {
    const daysAgo = Math.max(0, daysBetween(item.plannedFor, weekOf));
    if (daysAgo > 42) continue;
    const current = result.get(item.recipeId);
    result.set(item.recipeId, {
      count: (current?.count ?? 0) + 1,
      daysAgo: Math.min(current?.daysAgo ?? Number.POSITIVE_INFINITY, daysAgo),
    });
  }
  return result;
}

function recipeFamily(recipe: CatalogRecipe) {
  const text =
    `${recipe.name} ${recipe.ingredients.map((ingredient) => ingredient.name).join(' ')}`.toLowerCase();
  const families = [
    'chicken',
    'turkey',
    'beef',
    'pork',
    'salmon',
    'tuna',
    'cod',
    'prawn',
    'tofu',
    'egg',
    'lentil',
    'chickpea',
    'bean',
    'yogurt',
    'cottage cheese',
  ];
  return families.find((family) => text.includes(family)) ?? recipe.dietaryTags[0] ?? 'mixed';
}

function daysBetween(from: string, to: string) {
  const fromDate = new Date(`${from}T12:00:00Z`);
  const toDate = new Date(`${to}T12:00:00Z`);
  return Math.round((toDate.getTime() - fromDate.getTime()) / 86_400_000);
}

function planTitle(highProtein: boolean | undefined, preferred: PreparationMethod[]) {
  const methodLabel = preferred.length
    ? preferred.map((method) => method.replace(/-/g, ' ')).join(' + ')
    : null;
  if (highProtein && methodLabel) return `High-protein ${methodLabel} week`;
  if (highProtein) return 'High-protein week';
  if (methodLabel) return `${methodLabel.charAt(0).toUpperCase()}${methodLabel.slice(1)} week`;
  return 'Your meal week';
}

function stablePlanIndex(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1)
    hash = (hash * 33 + value.charCodeAt(index)) >>> 0;
  return hash;
}

export function recipeIdentityForMeal(meal: Pick<MealLogRecord, 'providerId'>): string | null {
  const providerId = meal.providerId?.trim();
  return providerId || null;
}

function isLoggedRecipe(
  recipe: CatalogRecipe,
  loggedRecipeIdentities: ReadonlySet<string>,
): boolean {
  const providerId = recipe.providerId?.trim();
  return providerId ? loggedRecipeIdentities.has(providerId) : false;
}

function isRecommendationCandidate(
  recipe: CatalogRecipe,
  profile: NutritionProfile,
  loggedRecipeIdentities: ReadonlySet<string>,
): boolean {
  return !isLoggedRecipe(recipe, loggedRecipeIdentities) && isRecipeAllowed(recipe, profile);
}

function recipeToPlanEntry(
  recipe: CatalogRecipe,
  localDate: string,
  servingQuantity = 1,
  mealType = recipe.mealType,
): MealPlanEntry {
  return {
    id: makeUuid(),
    localDate,
    mealType,
    name: recipe.name,
    source: 'curated',
    servingQuantity,
    servingUnit: 'serving',
    recipeId: recipe.id,
    providerId: recipe.providerId,
    nutrition: scaleNutrition(recipe.nutrition, servingQuantity),
    imageUri: recipeImageUri(recipe),
    recipeSnapshot: recipe,
  };
}

function scoreRecipe(
  recipe: CatalogRecipe,
  profile: NutritionProfile,
  target: DailyNutritionTarget,
  proteinLogged: number,
  remainingCalories: number,
  recentRecipeIds: string[],
) {
  const proteinNeed = Math.max(0, target.proteinG - proteinLogged);
  const proteinScore = Math.min(recipe.nutrition.proteinG, proteinNeed) * 3;
  const calorieFit = 40 * (1 - recipe.nutrition.calories / Math.max(1, remainingCalories));
  const repetitionPenalty = recentRecipeIds.includes(recipe.id) ? 120 : 0;
  return (
    proteinScore + calorieFit + recipeGoalFit(recipe, profile.goal, false) * 24 - repetitionPenalty
  );
}

function recipeGoalFit(
  recipe: CatalogRecipe,
  goal: NutritionProfile['goal'] | undefined,
  highProtein: boolean,
) {
  const goalTag = goal === 'lose' ? 'fat-loss' : goal === 'gain' ? 'weight-gain' : 'maintain';
  return (
    Number(goal != null && (recipe.goalTags?.includes(goalTag) ?? false)) +
    Number(highProtein && (recipe.goalTags?.includes('muscle-gain') ?? false))
  );
}

function addDays(localDate: string, days: number) {
  const date = new Date(`${localDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localDateKey(date);
}
