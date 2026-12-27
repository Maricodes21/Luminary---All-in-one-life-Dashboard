export type BodyGoal = 'maintain' | 'lose' | 'gain';
export type ActivityLevel = 'low' | 'moderate' | 'high';

export type BodyProfile = {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: 'female' | 'male';
  activityLevel: ActivityLevel;
  goal: BodyGoal;
};

const activityMultiplier: Record<ActivityLevel, number> = {
  low: 1.35,
  moderate: 1.55,
  high: 1.75,
};

const goalAdjustment: Record<BodyGoal, number> = {
  lose: -350,
  maintain: 0,
  gain: 300,
};

export function calculateMaintenanceCalories(profile: Omit<BodyProfile, "goal">): number {
  const sexConstant = profile.sex === 'male' ? 5 : -161;
  const bmr = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age + sexConstant;
  return Math.round(bmr * activityMultiplier[profile.activityLevel]);
}

export type EstimateGoal = BodyGoal | 'lean';
export type EstimateProfile = Omit<BodyProfile, 'goal'> & { goal: EstimateGoal };

export function calculateNutritionTargets(profile: EstimateProfile) {
  const maintenanceCalories = calculateMaintenanceCalories(profile);
  const delta = profile.goal === 'lean' ? Math.min(200, Math.round(maintenanceCalories * 0.05)) : goalAdjustment[profile.goal];
  const calories = Math.max(1200, maintenanceCalories + delta);
  const proteinG = Math.round(profile.weightKg * (profile.goal === 'gain' || profile.goal === 'lean' ? 2 : 1.8));
  const fatG = Math.round((calories * 0.25) / 9);
  const carbsG = Math.max(80, Math.round((calories - proteinG * 4 - fatG * 9) / 4));

  return {
    maintenanceCalories,
    calories,
    proteinG,
    carbsG,
    fatG,
  };
}

export function mealPrepSuggestion(goal: BodyGoal): string {
  if (goal === 'gain') return 'Batch a protein base, a dense carb, and one sauce so eating enough stays easy.';
  if (goal === 'lose') return 'Prep lean protein and high-volume sides first. Keep sauces measured but not joyless.';
  return 'Prep two flexible bases and let the details change. Consistency likes a little room.';
}
