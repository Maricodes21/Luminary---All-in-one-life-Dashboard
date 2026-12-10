import { COFID_2021_FOODS } from './data/cofid-2021.ts';
import type { FoodSearchProvider, FoodSearchQuery, FoodSearchResult } from './types.ts';

const COFID_SOURCE_URL =
  'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';

function normalized(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('en')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function matchScore(name: string, query: string): number {
  const food = normalized(name);
  const term = normalized(query);
  if (!term) return 0;
  if (food === term) return 1_000;
  if (food.startsWith(`${term} `)) return 700;
  if (food.includes(term)) return 500;
  const tokens = term.split(' ').filter((token) => token.length > 1);
  if (!tokens.length || !tokens.every((token) => food.includes(token))) return 0;
  return 250 + tokens.length * 10;
}

/**
 * Versioned, in-process adapter for the official UK CoFID 2021 workbook.
 *
 * CoFID does not publish a search API. Keeping a compact, attributed projection in the
 * function bundle avoids scraping GOV.UK at request time and gives every result a stable code.
 */
export class CofidFoodProvider implements FoodSearchProvider {
  readonly id = 'cofid';
  readonly enabled = true;

  async search(input: FoodSearchQuery): Promise<FoodSearchResult[]> {
    const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
    return COFID_2021_FOODS.map((food) => ({ food, score: matchScore(food[1], input.query) }))
      .filter((candidate) => candidate.score > 0 && candidate.food[2] !== null)
      .sort(
        (left, right) =>
          right.score - left.score || left.food[1].localeCompare(right.food[1], 'en'),
      )
      .slice(0, limit)
      .map(({ food }) => ({
        provider: 'cofid',
        providerId: `cofid:2021:${food[0]}`,
        name: food[1],
        sourceUrl: COFID_SOURCE_URL,
        sourceUrls: [COFID_SOURCE_URL],
        retrievedAt: '2021-03-19',
        verificationStatus: 'verified',
        countryRelevance: 'GB',
        sourceVersion: 'CoFID 2021',
        nutritionBasis: 'per_100_g',
        serving: {
          label: '100 g',
          quantity: 100,
          unit: 'g',
          calories: food[2] ?? undefined,
          proteinG: food[3] ?? undefined,
          carbsG: food[4] ?? undefined,
          fatG: food[5] ?? undefined,
        },
      }));
  }

  async lookupBarcode(): Promise<FoodSearchResult[]> {
    return [];
  }
}
