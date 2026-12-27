import { calculateNutritionTargets, type EstimateProfile } from './nutrition';

export function estimateDailyTargets(profile: EstimateProfile) {
  const { heightCm, weightKg, age, goal } = profile;
  if (!Number.isInteger(age) || age < 20 || age > 120) {
    return { error: 'Daily estimates are available for adults aged 20 to 120.' };
  }
  if (!(heightCm >= 80 && heightCm <= 260 && weightKg >= 20 && weightKg <= 500)) {
    return { error: 'Check your height in centimetres and weight in kilograms.' };
  }
  const bmi = weightKg / (heightCm / 100) ** 2;
  const { maintenanceCalories, calories, proteinG, carbsG, fatG } = calculateNutritionTargets(profile);
  if (bmi < 18.5 && goal === 'lose') {
    return { bmi, error: 'At this BMI, check with a dietitian before setting a deficit.' };
  }
  const macroCalories = 4 * (proteinG + carbsG) + 9 * fatG;
  if (maintenanceCalories < 1200 || calories < 1200 || calories > 10000 || Math.abs(calories - macroCalories) > 9 ||
      (goal === 'lose' && calories >= maintenanceCalories) ||
      (goal === 'maintain' && calories !== maintenanceCalories)) {
    return { bmi, error: 'These measurements fall outside the estimator’s range. Review them or enter your own targets.' };
  }
  return { bmi, maintenanceCalories, adjustment: calories - maintenanceCalories,
    targets: { calories, proteinG, carbsG, fatG } };
}
