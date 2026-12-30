import { stapleName } from './foodRanking';
import { compositionMatchScore } from '../../../supabase/functions/_shared/meals/foodIdentity';
import { COFID_2021_FOODS } from '../../../supabase/functions/_shared/meals/data/cofid-2021';
import type { FoodSearchResult } from './types';

const sourceUrl = 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';

export function searchOfflineFoodCatalogue(query: string, limit = 12): FoodSearchResult[] {
  const preferred = stapleName(query);
  return COFID_2021_FOODS
    .flatMap((entry) => {
      const [, name, calories] = entry;
      if (calories == null) return [];
      if (name === preferred) return [{ entry, score: Number.MAX_SAFE_INTEGER }];
      const score = compositionMatchScore(name, query);
      return score > 0 ? [{ entry, score }] : [];
    })
    .sort((a, b) => b.score - a.score || a.entry[1].length - b.entry[1].length)
    .slice(0, limit)
    .map(({ entry: [code, name, calories, proteinG, carbsG, fatG] }) => {
      const id = `cofid:2021:${code}`;
      const nutrition = { calories: calories!, proteinG, carbsG, fatG };
      return {
        id, name, source: 'cofid', providerId: id, nutrition, sourceUrls: [sourceUrl],
        sourceVersion: 'CoFID 2021', nutritionBasis: 'per_100_g', verificationStatus: 'verified',
        servings: [{ id: `${id}:100g`, providerId: id, unit: 'g', quantity: 100, grams: 100, nutrition }],
      };
    });
}
