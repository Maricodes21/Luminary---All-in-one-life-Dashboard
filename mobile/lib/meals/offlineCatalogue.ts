import { COFID_2021_FOODS } from '../../../supabase/functions/_shared/meals/data/cofid-2021';
import type { FoodSearchResult } from './types';

const sourceUrl = 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';

function words(value: string): string[] {
  return Array.from(value.toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu, '').match(/[a-z0-9]+/g) ?? []);
}

export function searchOfflineFoodCatalogue(query: string, limit = 12): FoodSearchResult[] {
  const terms = words(query);
  if (!terms.length) return [];
  const phrase = terms.join(' ');
  return COFID_2021_FOODS
    .flatMap((entry) => {
      const [, name, calories] = entry;
      if (calories == null) return [];
      const nameWords = words(name);
      const text = nameWords.join(' ');
      const matches = terms.every((term) => term === 'cooked'
        ? nameWords.some((word) => ['cooked', 'boiled', 'steamed', 'roasted', 'baked', 'fried', 'grilled'].includes(word))
        : nameWords.includes(term) || nameWords.includes(`${term}s`));
      if (!matches) return [];
      return [{ entry, score: text === phrase ? 1000 : text.startsWith(`${phrase} `) ? 100 : 10 }];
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
