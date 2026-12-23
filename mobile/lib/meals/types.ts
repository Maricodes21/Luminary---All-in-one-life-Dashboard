export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type NutritionProfile = {
  dateOfBirth: string;
  biologicalSex: 'female' | 'male';
  activityLevel: 'low' | 'moderate' | 'high';
  goal: 'lose' | 'maintain' | 'gain';
  heightCm: number;
  weightKg: number;
  updatedAt: string;
  dietaryPreferences?: string[];
  foodAllergies?: string[];
  dislikedIngredients?: string[];
  maxPrepMinutes?: number;
  countryCode?: string;
};

export type BodyMeasurement = {
  id: string;
  measuredAt: string;
  weightKg: number;
  heightCm?: number | null;
};

export type MealSource =
  | 'manual'
  | 'curated'
  | 'usda'
  | 'cofid'
  | 'open_food_facts'
  | 'community'
  | 'commercial'
  | 'ai_vision'
  | 'grounded_web';

export type NutritionValues = {
  calories: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

export type MealLogRecord = {
  id: string;
  planEntryId?: string;
  name: string;
  localDate: string;
  consumedAt: string;
  timezone: string;
  mealType: MealType;
  servingQuantity: number;
  servingUnit: string;
  nutrition: NutritionValues;
  source: MealSource;
  providerId?: string;
  notes?: string;
  imageUri?: string;
  confidence?: number | null;
  components?: MealLogComponent[];
};

export type MealLogComponent = {
  name: string;
  quantity: number;
  unit: string;
  nutrition: NutritionValues;
  source: MealSource;
  providerId?: string;
  sourceUrls?: string[];
  sourceVersion?: string;
  nutritionBasis?: 'per_100_g' | 'per_serving' | 'label_serving';
  gramsPerUnit?: number;
};

export type DailyNutritionTarget = {
  localDate: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  calculatedAt: string;
};

export type MealPreferences = Pick<
  NutritionProfile,
  'dietaryPreferences' | 'foodAllergies' | 'dislikedIngredients' | 'maxPrepMinutes'
>;

export type MealPlanTargets = Partial<
  Pick<DailyNutritionTarget, 'calories' | 'proteinG' | 'carbsG' | 'fatG'>
>;

export type MealMutation = {
  id: string;
  action: 'create' | 'update' | 'delete';
  entity: 'meal' | 'profile' | 'measurement' | 'target' | 'plan' | 'plan_entry' | 'feedback';
  payload: unknown;
  createdAt: string;
};

export type SuggestionFeedbackAction = 'accepted' | 'dismissed' | 'saved' | 'substituted';

export type MealUndo = {
  kind: 'meal' | 'planned-meal-added';
  record: MealLogRecord;
  createdAt: string;
};

export type MealsUserData = {
  profile: NutritionProfile | null;
  measurements: BodyMeasurement[];
  targets: Record<string, DailyNutritionTarget>;
  meals: MealLogRecord[];
  plans: MealPlan[];
  planHistory?: MealPlanHistoryEntry[];
  syncQueue: MealMutation[];
  undo: MealUndo | null;
};

export type MealPlanHistoryEntry = {
  recipeId: string;
  mealType: MealType;
  plannedFor: string;
  generatedAt: string;
};

export type FoodServing = {
  id: string;
  quantity: number;
  unit: string;
  label?: string;
  grams?: number | null;
  nutrition?: NutritionValues | null;
  providerId?: string;
};

export type FoodSearchResult = {
  requiresLabelReview?: boolean;
  id: string;
  name: string;
  source: MealSource;
  servings: FoodServing[];
  brand?: string;
  providerId?: string;
  imageUri?: string;
  confidence?: number | null;
  nutrition?: NutritionValues | null;
  sourceUrls?: string[];
  retrievedAt?: string;
  verificationStatus?: 'verified' | 'sourced_unverified';
  countryRelevance?: string;
  sourceVersion?: string;
  nutritionBasis?: 'per_100_g' | 'per_serving' | 'label_serving';
  aiAssisted?: boolean;
  interpretedQuery?: string;
};

export type MealPhotoAnalysisStatus = 'ready' | 'timeout' | 'unavailable' | 'quota' | 'budget';

export type MealPhotoAnalysis = {
  status: MealPhotoAnalysisStatus;
  ingredients: string[];
  reason?: string;
};

export type PhotoIngredientResolution = {
  ingredient: string;
  candidates: FoodSearchResult[];
};

export type RecipeIngredient = {
  id: string;
  name: string;
  quantity?: number | null;
  unit?: string | null;
  note?: string;
};

export type RecipeStep = {
  id: string;
  text: string;
  durationMinutes?: number | null;
  cue?: string;
};

export type RecipeSourcePlatform =
  | 'tiktok'
  | 'instagram'
  | 'pinterest'
  | 'youtube'
  | 'web'
  | 'original';

export type RecipeGoalTag =
  | 'fat-loss'
  | 'maintain'
  | 'muscle-gain'
  | 'weight-gain'
  | 'low-calorie'
  | 'high-calorie'
  | 'high-protein'
  | 'low-fat';

export type RecipeNutritionSource = {
  ingredientId?: string;
  providerId: string;
  sourceUrl?: string;
  sourceVersion?: string;
  nutritionBasis?: 'per_100_g' | 'per_serving' | 'label_serving';
  evidenceType?: 'creator_claim' | 'official_composition' | 'calculated';
};

export type RecipeProvenance = {
  platform: RecipeSourcePlatform;
  sourceUrl: string;
  creator?: string;
  reviewedAt: string;
  revision: string;
  nutritionSources: RecipeNutritionSource[];
};

export type Recipe = {
  id: string;
  name: string;
  source: MealSource;
  servings: number;
  description?: string;
  imageUri?: string;
  providerId?: string;
  nutrition?: NutritionValues | null;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  substitutions: string[];
  dietaryTags: string[];
  prepMinutes?: number;
  cookMinutes?: number;
  provenance?: RecipeProvenance;
  goalTags?: RecipeGoalTag[];
};

export type MealPlanEntry = {
  cookServings?: number;
  id: string;
  localDate: string;
  mealType: MealType;
  name: string;
  source: MealSource;
  servingQuantity: number;
  servingUnit: string;
  recipeId?: string;
  providerId?: string;
  nutrition?: NutritionValues | null;
  note?: string;
  imageUri?: string;
  recipeSnapshot?: Recipe;
};

export type MealPlan = {
  id: string;
  weekOf: string;
  periodDays?: number;
  title: string;
  /** Undefined for older local plans. Null means the plan has no nutrition targets. */
  targets?: MealPlanTargets | null;
  entries: MealPlanEntry[];
  createdAt: string;
};

export type DailySuggestion = {
  localDate: string;
  entries: MealPlanEntry[];
  rationale?: string;
  totals?: NutritionValues | null;
};

export type InterpretedFoodQuery = {
  rawQuery: string;
  normalizedQuery: string;
  source: MealSource;
  providerId?: string;
  mealType?: MealType;
  nutrition?: NutritionValues | null;
  serving?: FoodServing | null;
  confidence?: number | null;
};

export type MealTotals = {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  macrosComplete: boolean;
};

export type RemainingNutrition = {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};
