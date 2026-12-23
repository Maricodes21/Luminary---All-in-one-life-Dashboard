import { COFID_2021_FOODS } from '../../../supabase/functions/_shared/meals/data/cofid-2021';
import type { CompleteNutrition, RecipeDefinition } from './catalog';

const sourceUrl = 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';

const bases = [
  { key: 'kidney-bean', name: 'Kidney bean', code: '13-660', ingredient: 'canned red kidney beans, heated and drained' },
  { key: 'lentil', name: 'Lentil', code: '13-661', ingredient: 'cooked green lentils' },
  { key: 'blackeye-bean', name: 'Black-eyed bean', code: '13-063', ingredient: 'cooked black-eyed beans' },
] as const;

const vegetables = [
  { key: 'tomato', name: 'tomato', code: '13-519', ingredient: 'cherry tomatoes' },
  { key: 'cabbage', name: 'red cabbage', code: '13-190', ingredient: 'red cabbage' },
  { key: 'cucumber', name: 'cucumber', code: '13-523', ingredient: 'cucumber' },
] as const;

export function buildBowlVariations(): RecipeDefinition[] {
  const foods = new Map(COFID_2021_FOODS.map((food) => [food[0], food]));
  return bases.flatMap((base) => vegetables.flatMap((vegetable) => {
    const components = [
      [base.code, base.ingredient, 360],
      ['11-869', 'cooked brown rice', 300],
      [vegetable.code, vegetable.ingredient, 180],
      ['14-386', 'Hass avocado flesh', 140],
      ['14-131', 'lime flesh', 40],
    ] as const;
    const nutrition: CompleteNutrition = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    for (const [code, , grams] of components) {
      const item = foods.get(code);
      if (!item) return [];
      const [, , calories, proteinG, carbsG, fatG] = item;
      if (calories == null || proteinG == null || carbsG == null || fatG == null) return [];
      // Components are batch amounts. Nutrition is for one of two portions.
      const scale = grams / 200;
      nutrition.calories += calories * scale;
      nutrition.proteinG += proteinG * scale;
      nutrition.carbsG += carbsG * scale;
      nutrition.fatG += fatG * scale;
    }
    const id = 'recipe_bowl_' + base.key + '_' + vegetable.key;
    const name = base.name + ' and ' + vegetable.name + ' rice bowl';
    return (['dinner', 'lunch'] as const).map((mealType): RecipeDefinition => {
      const recipeId = id + '_' + mealType;
      return {
        id: recipeId,
        name,
        mealType,
        servings: 2,
        description: 'A rice and bean bowl with avocado and lime. The prep time assumes the grains and pulses are ready to eat.',
        nutrition,
        prepMinutes: 15,
        cookMinutes: 0,
        ingredients: components.map(([, ingredient, grams]) => [ingredient, grams, 'g']),
        steps: [
          ['Chop the vegetable, slice the avocado and crush the lime flesh for dressing.', 8, [2, 3, 4], 'Keep the vegetable pieces bite-sized.'],
          ['Divide the cooked rice, beans and vegetables between two bowls. Add avocado and dress with lime.', 7, [0, 1, 2, 3, 4], 'Mix the lime through just before serving.'],
        ],
        substitutions: [],
        dietaryTags: ['vegetarian', 'vegan', 'dairy-free', 'gluten-free'],
        provenance: {
          platform: 'original',
          sourceUrl,
          revision: 'bowl-family-1',
          reviewedAt: '2026-12-23',
          nutritionSources: components.map(([code], index) => ({
            ingredientId: recipeId + '_ingredient_' + (index + 1),
            providerId: 'cofid:2021:' + code,
            sourceUrl,
            sourceVersion: 'CoFID 2021',
            nutritionBasis: 'per_100_g',
            evidenceType: 'official_composition',
          })),
        },
      };
    });
  }));
}
