import type { FoodSearchResult } from './types';
import { normalizePortionUnit } from './portionWeights';

export function parseFoodQuery(query: string) {
  const text = query.trim();
  const match = text.match(/^(\d+(?:[.,]\d+)?)\s*(grams?|kg|g|ml|l|tablespoons?|tbsp|teaspoons?|tsp|cups?|slices?|pieces?|servings?)\s+(?:of\s+)?(.+)$/i);
  if (!match) return { name: text };
  const quantity = Number(match[1].replace(',', '.'));
  if (!(quantity > 0 && quantity <= 100000)) return { name: text };
  return { name: match[3], quantity, unit: normalizePortionUnit(match[2]) };
}

// Prefer a named, editable staple over composite recipes. The display name still
// shows the exact preparation (for example cooked versus dry rice).
const stapleExamples: Record<string, string> = {
  apple: 'Apples, eating, raw, flesh and skin',
  banana: 'Bananas, flesh only',
  bread: 'Bread, white, sliced',
  butter: 'Butter, salted',
  chicken: 'Chicken, breast, grilled without skin, meat only',
  egg: 'Eggs, chicken, whole, raw',
  honey: 'Honey',
  milk: 'Milk, whole, pasteurised, average',
  'olive oil': 'Oil, olive',
  rice: 'Rice, white, long grain, boiled in unsalted water',
  sugar: 'Sugar, white',
};

export function stapleName(query: string) {
  const key = canonicalFoodKey(query);
  return Object.hasOwn(stapleExamples, key) ? stapleExamples[key] : undefined;
}

export function foodGroup(query: string, result: FoodSearchResult) {
  const needle = canonicalFoodKey(query);
  const name = canonicalFoodKey(result.name);
  const brand = canonicalFoodKey(result.brand ?? '');
  if (!needle) return 'Other matches';
  if (!brand && result.name === stapleName(needle)) return 'Best match';
  if ((!brand && name === needle) || (brand && needle === brand + ' ' + name)) return 'Best match';
  const base = canonicalFoodKey(result.name.split(',')[0]);
  if (!brand && name.split(' ').sort().join(' ') === needle.split(' ').sort().join(' ')) {
    return 'Best match';
  }
  if (base === needle && /^(salted|unsalted|raw|plain|whole|fresh|cooked|boiled|dried)$/.test(name.slice(base.length + 1))) {
    return brand ? 'Brands' : 'Best match';
  }
  if (brand && needle.startsWith(brand + ' ') && name.includes(needle.slice(brand.length + 1))) return 'Best match';
  if (!brand && (base === needle || name === 'unsalted ' + needle || name === 'salted ' + needle)) {
    return 'Other matches';
  }
  if (!brand && (result.source === 'cofid' || result.source === 'usda') &&
      needle.split(' ').length > 1 && needle.split(' ').every((word) => name.split(' ').includes(word))) {
    return 'Other matches';
  }
  if (brand && (name === needle || base === needle || name.endsWith(' ' + needle))) return 'Brands';
  return 'Related foods';
}

export function rankAndDedupeFoods(query: string, ...groups: FoodSearchResult[][]) {
  const needle = canonicalFoodKey(query);
  const terms = searchTerms(query);
  const unique = new Map<string, { result: FoodSearchResult; score: number }>();
  groups.flat().forEach((result, index) => {
    const key = canonicalFoodKey(`${result.brand ?? ''} ${result.name}`);
    if (canonicalFoodKey(query) === 'pap' && !/\bpap\b/.test(key)) return;
    const name = canonicalFoodKey(result.name);
    const group = foodGroup(query, result);
    const words = key.split(' ');
    const matches = terms.filter((term) => words.some((word) =>
      word.startsWith(term) || word + 's' === term ||
      (term === 'cooked' && ['boiled', 'steamed', 'roasted', 'baked', 'grilled', 'fried'].includes(word))));

    if (terms.length && !result.aiAssisted && matches.length < terms.length) return;
    const personal = result.id.startsWith('recent:') ? (needle ? 100 : 700) : 0;
    const exact = name === needle ? 300 : 0;
    const prefix = needle && name.startsWith(needle + ' ') ? 120 : 0;
    const coverage = terms.length
      ? terms.filter((term) => words.includes(term)).length / terms.length * 180
      : 0;
    const verified =
      result.verificationStatus === 'verified' ? 80 : result.source === 'grounded_web' ? -20 : 30;
    const complete =
      [
        result.nutrition?.calories,
        result.nutrition?.proteinG,
        result.nutrition?.carbsG,
        result.nutrition?.fatG,
      ].filter((value) => typeof value === 'number').length * 8;
    const priority = ['Best match', 'Other matches', 'Brands', 'Related foods'].indexOf(group);
    const defaultPortion = group === 'Best match' && result.verificationStatus === 'verified' &&
      !result.id.startsWith('recent:') ? 150 : 0;
    const score = -priority * 2000 + defaultPortion + personal + exact + prefix + coverage + verified + complete - index * 0.01;
    const current = unique.get(key);
    if (!current || score > current.score) unique.set(key, { result, score });
  });
  return [...unique.values()].sort((a, b) => b.score - a.score).map((item) => item.result);
}

export function searchTerms(query: string) {
  return canonicalFoodKey(query)
    .split(' ')
    .filter((term) => term.length > 1 && !['and', 'with', 'the'].includes(term));
}

export function canonicalFoodKey(value: string) {
  return value
    .toLocaleLowerCase('en')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(chik+en)\b/g, 'chicken')
    .replace(/\b(veggies)\b/g, 'vegetables')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
