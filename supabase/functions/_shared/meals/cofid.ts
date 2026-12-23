import { compositionMatchScore } from './foodIdentity.ts';
import { COFID_2021_FOODS } from './data/cofid-2021.ts';
import type { FoodSearchProvider, FoodSearchQuery, FoodSearchResult } from './types.ts';

const COFID_SOURCE_URL =
  'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';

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
    return COFID_2021_FOODS.map((food) => ({ food, score: compositionMatchScore(food[1], input.query) }))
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
