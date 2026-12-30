import { z } from 'zod';
import type { MealPlanTargets, NutritionProfile } from './meals/types';

const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const workHours = z.object({ start: clock, end: clock }).refine((hours) => hours.start !== hours.end);
const weekdays = z.array(z.number().int().min(0).max(6)).max(7);
const foodName = z.string().trim().min(1).max(80);
const targetValue = z.number().positive().max(10000).optional();
const targets = z.object({ calories: targetValue, proteinG: targetValue, carbsG: targetValue, fatG: targetValue });

const dayWindow = z.object({
  id: z.string().min(1), name: z.string().trim().min(1).max(32), start: clock, end: clock,
}).refine((w) => w.start !== w.end);
export type DayWindow = z.infer<typeof dayWindow>;
export const workScheduleSchema = z.object({
  windows: z.array(dayWindow).max(20).refine((items) =>
    new Set(items.map((w) => w.id)).size === items.length &&
    new Set(items.map((w) => w.name.trim().toLowerCase())).size === items.length &&
    items.every((w) => !['work', 'anytime', 'any time'].includes(w.name.trim().toLowerCase()))).optional(),
  mode: z.enum(['regular', 'shifts', 'flexible']),
  days: weekdays,
  shared: workHours.nullable(),
  weekdays: z.record(workHours.nullable()),
  overrides: z.record(workHours.nullable()),
});
export const foodPreferencesSchema = z.object({
  timesOnly: z.boolean().optional(),
  mealTimes: z.object({
    breakfast: clock.optional(), lunch: clock.optional(), dinner: clock.optional(), snack: clock.optional(),
  }).optional(),
  diet: z.array(foodName),
  replacesProfileDiet: z.boolean().optional(),
  allergies: z.array(foodName).optional(),
  dislikes: z.array(foodName).optional(),
  exclusions: z.array(foodName).max(24).nullable(),
  servings: z.number().int().min(1).max(12),
  minutes: z.number().int().min(5).max(240),
  targets: targets.nullable().optional(),
  targetGoal: z.enum(['lose', 'maintain', 'lean', 'gain']).optional(),
});
export const workoutPreferencesSchema = z.object({
  categories: z.array(z.enum(['calisthenics', 'gym', 'cardio', 'cycling', 'yoga'])).min(1).max(5),
  goal: z.enum(['strength', 'endurance', 'momentum']),
  weekdays: weekdays,
  minutes: z.number().int().min(10).max(120),
});
export const preferenceSchemas = {
  work: workScheduleSchema,
  meals: foodPreferencesSchema,
  workouts: workoutPreferencesSchema,
};
export type TrackerPreferences = { [K in keyof typeof preferenceSchemas]?: z.infer<(typeof preferenceSchemas)[K]> };
export type PreferenceKey = keyof TrackerPreferences;
export type WorkSchedule = z.infer<typeof workScheduleSchema>;
export type WorkHours = z.output<typeof workHours>;
export type MealTimes = NonNullable<z.infer<typeof foodPreferencesSchema>['mealTimes']>;
export type FoodPreferences = z.infer<typeof foodPreferencesSchema>;
export type WorkoutPreferences = z.infer<typeof workoutPreferencesSchema>;

export const emptyWork: WorkSchedule = {
  mode: 'regular', days: [], shared: { start: '09:00', end: '17:00' }, weekdays: {}, overrides: {},
};
export const emptyFood: FoodPreferences = { diet: [], exclusions: null, servings: 1, minutes: 30 };
export const emptyWorkout: WorkoutPreferences = { categories: ['calisthenics'], goal: 'momentum', weekdays: [], minutes: 35 };

export function workHoursOn(schedule: WorkSchedule | undefined, date: string): WorkHours | null | undefined {
  if (!schedule) return undefined;
  if (Object.hasOwn(schedule.overrides, date)) return schedule.overrides[date];
  const weekday = new Date(date + 'T12:00:00').getDay();
  if (Object.hasOwn(schedule.weekdays, weekday)) return schedule.weekdays[weekday];
  if (schedule.mode === 'shifts' || !schedule.days.includes(weekday)) return undefined;
  return schedule.shared ?? undefined;
}

export function mealSettingsFor(food: FoodPreferences | undefined, legacy: NutritionProfile | null | undefined) {
  if (!food || food.timesOnly) return legacy ?? {};
  return {
    ...(legacy ?? {}),
    ...(food.targetGoal && { goal: food.targetGoal === 'lean' ? 'gain' as const : food.targetGoal }),
    dietaryPreferences: food.replacesProfileDiet ? food.diet : [...new Set([...(legacy?.dietaryPreferences ?? []), ...food.diet])],
    foodAllergies: [...new Set([...(food.allergies ?? legacy?.foodAllergies ?? []), ...(food.exclusions ?? [])])],
    dislikedIngredients: food.dislikes ?? legacy?.dislikedIngredients,
    maxPrepMinutes: food.minutes,
  };
}

export function dailyGoalsFor(food: FoodPreferences | undefined, legacy: MealPlanTargets | null) {
  return food?.targets === undefined ? legacy : food.targets;
}

// Free-form exclusions without reviewed aliases remain unresolved. Confirming
// that the list is empty is distinct from leaving the question unanswered.
export const reviewedFoodExclusions = [
  'dairy', 'egg', 'fish', 'shellfish', 'peanut', 'tree nuts', 'soy', 'wheat', 'gluten', 'sesame',
  'avocado', 'tomato', 'cucumber', 'cabbage', 'beans', 'lentils', 'rice',
] as const;

export function unresolvedFoodExclusion(food: FoodPreferences | undefined) {
  if (!food || food.timesOnly) return null;
  if (food.exclusions === null) return 'Confirm your foods to avoid to get personalised recipes.';
  const known = new Set<string>(reviewedFoodExclusions);
  const unresolved = food.exclusions.find((name) => !known.has(name.toLowerCase()));
  return unresolved ? 'We couldn’t check recipes for “' + unresolved + '”.' : null;
}
