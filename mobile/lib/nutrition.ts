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

// 2023 Dietary Reference Intakes, adult EER. Coefficients are specific to
// activity category and sex, with height in cm and weight in kg.
// https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
const energyEquations = {
  female: {
    low:      { base: 575.77, age: 7.01, height: 6.60, weight: 12.14 },
    moderate: { base: 710.25, age: 7.01, height: 6.54, weight: 12.34 },
    high:     { base: 511.83, age: 7.01, height: 9.07, weight: 12.56 },
  },
  male: {
    low:      { base: 581.47, age: 10.83, height: 8.30, weight: 14.94 },
    moderate: { base: 1004.82, age: 10.83, height: 6.52, weight: 15.91 },
    high:     { base: -517.88, age: 10.83, height: 15.61, weight: 19.11 },
  },
};

const goalAdjustment: Record<BodyGoal, number> = {
  lose: -350,
  maintain: 0,
  gain: 300,
};

export function calculateMaintenanceCalories(profile: Omit<BodyProfile, "goal">): number {
  const equation = energyEquations[profile.sex][profile.activityLevel];
  return Math.round(equation.base - equation.age * profile.age +
    equation.height * profile.heightCm + equation.weight * profile.weightKg);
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
