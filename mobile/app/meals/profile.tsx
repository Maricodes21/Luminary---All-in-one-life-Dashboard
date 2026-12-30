import { Redirect } from 'expo-router';

export default function NutritionProfileScreen() {
  return <Redirect href="/meals/plan-builder?profile=1" />;
}
