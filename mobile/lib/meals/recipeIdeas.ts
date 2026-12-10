import type { CatalogRecipe, PreparationMethod } from './catalog';
import type { RecipePriority } from './localMealAi';
import { isRecipeAllowed } from './recommendations';
import type { MealType, NutritionProfile } from './types';

type IdeaPreferences = Pick<NutritionProfile, 'dietaryPreferences' | 'foodAllergies' | 'dislikedIngredients' | 'maxPrepMinutes'>;
type IdeaFilters = {
  profile?: IdeaPreferences | null;
  mealType?: MealType;
  method?: PreparationMethod;
  maxMinutes: number;
  pantry: string;
  priority: RecipePriority;
  recentIds?: readonly string[];
};

export function rankRecipeIdeas(catalogue: readonly CatalogRecipe[], filters: IdeaFilters) {
  const pantry = [...new Set(filters.pantry.split(/[,;\n]+/).map(tokenize).filter((words) => words.length).map((words) => words.join(' ')))];
  const recent = new Set(filters.recentIds ?? []);
  return catalogue.flatMap((recipe) => {
    const minutes = recipe.prepMinutes + recipe.cookMinutes;
    if (!isRecipeAllowed(recipe, filters.profile ?? {}) || minutes > filters.maxMinutes ||
        (filters.mealType && recipe.mealType !== filters.mealType) ||
        (filters.method && !recipe.preparationMethods.includes(filters.method))) return [];
    const ingredients = recipe.ingredients.map((item) => tokenize(item.name));
    const matches = pantry.filter((entry) => {
      const wanted = entry.split(' ');
      return ingredients.some((words) => wanted.every((word) => words.includes(word)));
    });
    return [{ recipe, minutes, matches, recent: recent.has(recipe.id) }];
  }).sort((a, b) => {
    const priorityDifference =
      filters.priority === 'quick' ? a.minutes - b.minutes :
      filters.priority === 'protein' ? b.recipe.nutrition.proteinG - a.recipe.nutrition.proteinG :
      filters.priority === 'pantry' ? b.matches.length - a.matches.length :
      Number(a.recent) - Number(b.recent);
    return priorityDifference || Number(a.recent) - Number(b.recent) ||
      b.matches.length - a.matches.length || a.minutes - b.minutes || a.recipe.name.localeCompare(b.recipe.name);
  });
}

function tokenize(value: string) {
  return (value.toLowerCase().match(/\p{L}+/gu) ?? []).map((word) => word.replace(/s$/, ''));
}
