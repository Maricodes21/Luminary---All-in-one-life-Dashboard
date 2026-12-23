import { localDateKey } from './dates';
import { calculateNutritionTargets } from '../nutrition';
import type {
  DailyNutritionTarget,
  MealLogRecord,
  MealMutation,
  MealPlan,
  MealPlanEntry,
  MealsUserData,
  NutritionProfile,
  SuggestionFeedbackAction,
} from './types';

export function createEmptyMealsUser(): MealsUserData {
  return {
    profile: null,
    measurements: [],
    targets: {},
    meals: [],
    plans: [],
    planHistory: [],
    syncQueue: [],
    undo: null,
  };
}

export function updateNutritionProfile(
  current: MealsUserData,
  profile: NutritionProfile,
  localDate: string,
  at = new Date(),
): MealsUserData {
  const timestamp = at.toISOString();
  const profileRecord = { ...profile, updatedAt: profile.updatedAt || timestamp };
  const previousMeasurement = current.measurements.at(-1);
  const measurementChanged =
    !previousMeasurement ||
    previousMeasurement.weightKg !== profile.weightKg ||
    previousMeasurement.heightCm !== profile.heightCm;
  const measurement = measurementChanged
      ? {
        id: makeUuid(),
        measuredAt: timestamp,
        weightKg: profile.weightKg,
        heightCm: profile.heightCm,
      }
    : null;
  const calculated = calculateNutritionTargets({
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    age: ageOnDate(profile.dateOfBirth, at),
    sex: profile.biologicalSex,
    activityLevel: profile.activityLevel,
    goal: profile.goal,
  });
  const target: DailyNutritionTarget = {
    localDate,
    calories: calculated.calories,
    proteinG: calculated.proteinG,
    carbsG: calculated.carbsG,
    fatG: calculated.fatG,
    calculatedAt: timestamp,
  };

  return {
    ...current,
    profile: profileRecord,
    measurements: measurement ? [...current.measurements, measurement] : current.measurements,
    targets: { ...current.targets, [localDate]: target },
    syncQueue: [
      ...current.syncQueue,
      mutation('profile', 'update', profileRecord, at),
      ...(measurement ? [mutation('measurement', 'create', measurement, at)] : []),
      mutation('target', current.targets[localDate] ? 'update' : 'create', target, at),
    ],
  };
}

export function ensureDailyTarget(current: MealsUserData, localDate: string, at = new Date()): MealsUserData {
  if (current.targets[localDate] || !current.profile) return current;
  return updateNutritionProfile(current, current.profile, localDate, at);
}

export function addMealToUser(current: MealsUserData, meal: MealLogRecord, at = new Date()): MealsUserData {
  if (meal.planEntryId && current.meals.some((item) => item.planEntryId === meal.planEntryId)) {
    return current;
  }
  return {
    ...current,
    meals: [meal, ...current.meals.filter((item) => item.id !== meal.id)],
    undo: meal.planEntryId ? { kind: 'planned-meal-added', record: meal, createdAt: at.toISOString() } : null,
    syncQueue: [...current.syncQueue, mutation('meal', 'create', meal, at)],
  };
}

export function logPlannedMealForUser(
  current: MealsUserData,
  entry: MealPlanEntry,
  details: Pick<MealLogRecord, 'servingQuantity' | 'nutrition' | 'timezone' | 'imageUri'>,
  at = new Date(),
): MealsUserData {
  const liveEntry = current.plans.flatMap((plan) => plan.entries).find((item) => item.id === entry.id);
  // A stale recipe screen must not log an occurrence that was swapped or removed.
  if (liveEntry !== entry) return current;
  return addMealToUser(current, {
    ...details,
    id: makeUuid(),
    planEntryId: entry.id,
    name: entry.name,
    localDate: entry.localDate,
    consumedAt: entry.localDate === localDateKey(at)
      ? at.toISOString()
      : new Date(entry.localDate + 'T12:00:00').toISOString(),
    mealType: entry.mealType,
    servingUnit: entry.servingUnit,
    source: entry.source,
    providerId: entry.providerId ?? entry.recipeSnapshot?.providerId,
  }, at);
}

export function updateMealForUser(
  current: MealsUserData,
  mealId: string,
  updates: Partial<Omit<MealLogRecord, 'id'>>,
  at = new Date(),
): MealsUserData {
  const existing = current.meals.find((meal) => meal.id === mealId);
  if (!existing) return current;
  const meal = { ...existing, ...updates, nutrition: updates.nutrition ?? existing.nutrition };
  return {
    ...current,
    meals: current.meals.map((item) => (item.id === mealId ? meal : item)),
    undo: null,
    syncQueue: [...current.syncQueue, mutation('meal', 'update', meal, at)],
  };
}

export function deleteMealFromUser(current: MealsUserData, mealId: string, at = new Date()): MealsUserData {
  const record = current.meals.find((meal) => meal.id === mealId);
  if (!record) return current;
  return {
    ...current,
    meals: current.meals.filter((meal) => meal.id !== mealId),
    undo: { kind: 'meal', record, createdAt: at.toISOString() },
    syncQueue: [...current.syncQueue, mutation('meal', 'delete', { id: mealId, planEntryId: record.planEntryId }, at)],
  };
}

export function undoLastMealDeletion(current: MealsUserData, at = new Date()): MealsUserData {
  if (!current.undo) return current;
  if (current.undo.kind === 'planned-meal-added') {
    return { ...deleteMealFromUser(current, current.undo.record.id, at), undo: null };
  }
  const record = current.undo.record;
  if (record.planEntryId) {
    return { ...addMealToUser(current, { ...record, id: makeUuid() }, at), undo: null };
  }
  const restored = record;
  return {
    ...current,
    meals: [restored, ...current.meals.filter((meal) => meal.id !== restored.id)],
    undo: null,
    syncQueue: [...current.syncQueue, mutation('meal', 'create', restored, at)],
  };
}

export function dismissMealDeletion(current: MealsUserData): MealsUserData {
  if (!current.undo) return current;
  return { ...current, undo: null };
}

export function reconcilePlannedMeal(
  current: MealsUserData,
  attempted: MealLogRecord,
  confirmed: MealLogRecord | null,
): MealsUserData {
  if (confirmed?.id === attempted.id && confirmed.planEntryId === attempted.planEntryId) return current;
  const stillVisible = current.meals.some((item) => item.id === attempted.id);
  const anotherLocalLog = current.meals.some(
    (item) => item.id !== attempted.id && item.planEntryId === attempted.planEntryId,
  );
  if (!stillVisible && !confirmed) return current;
  const remaining = current.meals.filter((item) => item.id !== attempted.id);
  return {
    ...current,
    meals: confirmed && !anotherLocalLog ? [confirmed, ...remaining] : remaining,
    undo: current.undo?.record.id === attempted.id ? null : current.undo,
  };
}

export function mergeHydratedMeals(
  remoteMeals: MealLogRecord[],
  localMeals: MealLogRecord[],
  syncQueue: MealMutation[],
): MealLogRecord[] {
  const pendingActions = new Map<string, MealMutation['action']>();
  syncQueue.forEach((mutation) => {
    if (mutation.entity !== 'meal') return;
    const mealId = (mutation.payload as { id?: string } | null)?.id;
    if (mealId) pendingActions.set(mealId, mutation.action);
  });

  const merged = new Map(
    remoteMeals
      .filter((meal) => pendingActions.get(meal.id) !== 'delete')
      .map((meal) => [meal.id, meal]),
  );
  localMeals.forEach((meal) => {
    const action = pendingActions.get(meal.id);
    if (action === 'create' || action === 'update') {
      merged.set(meal.id, meal);
      return;
    }
    const remote = merged.get(meal.id);
    if (remote && remote.components === undefined && meal.components?.length &&
        remote.notes === meal.notes && remote.servingQuantity === meal.servingQuantity &&
        remote.servingUnit === meal.servingUnit &&
        remote.nutrition.calories === meal.nutrition.calories &&
        remote.nutrition.proteinG === meal.nutrition.proteinG &&
        remote.nutrition.carbsG === meal.nutrition.carbsG &&
        remote.nutrition.fatG === meal.nutrition.fatG) {
      merged.set(meal.id, { ...remote, components: meal.components });
    }
  });

  const localOccurrences = new Map(localMeals
    .filter((meal) => meal.planEntryId && pendingActions.has(meal.id))
    .map((meal) => [meal.planEntryId, meal.id]));
  return [...merged.values()]
    .filter((meal) => !localOccurrences.has(meal.planEntryId) || localOccurrences.get(meal.planEntryId) === meal.id)
    .sort((left, right) => right.consumedAt.localeCompare(left.consumedAt));
}

export function mergeHydratedPlans(
  remotePlans: MealPlan[],
  localPlans: MealPlan[],
  syncQueue: MealMutation[],
): MealPlan[] {
  const hasPendingPlanChange = syncQueue.some(
    (item) => item.entity === 'plan' || item.entity === 'plan_entry',
  );
  return hasPendingPlanChange ? localPlans : remotePlans;
}

export function replacePlansForUser(
  current: MealsUserData,
  plans: MealPlan[],
  at = new Date(),
): MealsUserData {
  const replacementIds = new Set(plans.map((plan) => plan.id));
  const supersededIds = current.plans
    .map((plan) => plan.id)
    .filter((planId) => !replacementIds.has(planId));

  const previousEntries = current.plans.flatMap((plan) => plan.entries.map((entry) => ({
    recipeId: entry.recipeId,
    mealType: entry.mealType,
    plannedFor: entry.localDate,
    generatedAt: plan.createdAt,
  }))).filter((entry): entry is { recipeId: string; mealType: MealPlan['entries'][number]['mealType']; plannedFor: string; generatedAt: string } => !!entry.recipeId);
  const history = [...(current.planHistory ?? []), ...previousEntries]
    .filter((entry, index, entries) => entries.findIndex((candidate) => candidate.recipeId === entry.recipeId && candidate.plannedFor === entry.plannedFor) === index)
    .sort((left, right) => right.plannedFor.localeCompare(left.plannedFor))
    .slice(0, 180);

  return {
    ...current,
    plans,
    planHistory: history,
    syncQueue: [
      ...current.syncQueue,
      ...(supersededIds.length > 0
        ? [mutation('plan', 'delete', { planIds: supersededIds }, at)]
        : []),
      mutation('plan', 'update', plans, at),
    ],
  };
}

export function importLegacyMealsForUser(
  current: MealsUserData,
  imported: Pick<MealsUserData, 'meals' | 'plans'>,
  at = new Date(),
): MealsUserData {
  if (current.meals.length > 0 || current.plans.length > 0) return current;
  if (!imported.meals.length && !imported.plans.length) return current;
  return {
    ...current,
    meals: imported.meals,
    plans: imported.plans,
    syncQueue: [
      ...current.syncQueue,
      ...imported.meals.map((meal) => mutation('meal', 'create', meal, at)),
      ...(imported.plans.length ? [mutation('plan', 'update', imported.plans, at)] : []),
    ],
  };
}

export function addPlanEntryToUser(
  current: MealsUserData,
  planId: string,
  entry: MealPlan['entries'][number],
  at = new Date(),
): MealsUserData {
  if (!current.plans.some((plan) => plan.id === planId)) return current;
  return {
    ...current,
    plans: current.plans.map((plan) => plan.id === planId
      ? { ...plan, entries: [...plan.entries.filter((item) => item.id !== entry.id), entry] }
      : plan),
    syncQueue: [...current.syncQueue, mutation('plan_entry', 'update', { planId, entry }, at)],
  };
}

export function deletePlanEntryFromUser(
  current: MealsUserData,
  planId: string,
  entryId: string,
  at = new Date(),
): MealsUserData {
  const exists = current.plans.some((plan) => plan.id === planId && plan.entries.some((entry) => entry.id === entryId));
  if (!exists) return current;
  return {
    ...current,
    plans: current.plans.map((plan) => plan.id === planId
      ? { ...plan, entries: plan.entries.filter((entry) => entry.id !== entryId) }
      : plan),
    syncQueue: [...current.syncQueue, mutation('plan_entry', 'delete', { planId, entryId }, at)],
  };
}

export function addSuggestionFeedbackToUser(
  current: MealsUserData,
  candidateId: string,
  action: SuggestionFeedbackAction,
  context: Record<string, unknown> = {},
  at = new Date(),
): MealsUserData {
  const payload = {
    id: makeUuid(),
    localDate: localDateFromDate(at),
    candidateId,
    action,
    context,
    createdAt: at.toISOString(),
  };
  return {
    ...current,
    syncQueue: [...(Array.isArray(current.syncQueue) ? current.syncQueue : []), mutation('feedback', 'create', payload, at)],
  };
}

export function ageOnDate(dateOfBirth: string, date: Date): number {
  const [year, month, day] = dateOfBirth.split('-').map(Number);
  if (!year || !month || !day) return 30;
  let age = date.getFullYear() - year;
  const birthdayPassed = date.getMonth() + 1 > month || (date.getMonth() + 1 === month && date.getDate() >= day);
  if (!birthdayPassed) age -= 1;
  return Math.max(13, Math.min(120, age));
}

function mutation(
  entity: 'meal' | 'profile' | 'measurement' | 'target' | 'plan' | 'plan_entry' | 'feedback',
  action: 'create' | 'update' | 'delete',
  payload: unknown,
  at: Date,
) {
  return {
    id: makeId('mutation', at),
    entity,
    action,
    payload,
    createdAt: at.toISOString(),
  } as const;
}

function localDateFromDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function makeId(prefix: string, at = new Date()): string {
  return `${prefix}_${at.getTime()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function makeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
