export type ParsedMealPart = { name: string; quantity: string; unit: string };

const UNIT_ALIASES: Record<string, string> = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', millilitre: 'ml', millilitres: 'ml', l: 'l', litre: 'l', litres: 'l',
  cup: 'cup', cups: 'cup', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', slice: 'slice', slices: 'slice',
  piece: 'piece', pieces: 'piece', serving: 'serving', servings: 'serving',
};

const WORD_NUMBERS: Record<string, string> = { a: '1', an: '1', one: '1', two: '2', three: '3', four: '4', half: '0.5' };

export function parseMealDescription(value: string): ParsedMealPart[] {
  return value
    .replace(/\s+(?:and|plus)\s+/gi, ',')
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((part) => parsePart(part))
    .filter((part) => part.name.length > 0);
}

function parsePart(value: string, preserveUnknown = false): ParsedMealPart {
  const normalized = value.replace(/^\s*(?:with|and)\s+/i, '').trim();
  const match = normalized.match(/^(\d+(?:\.\d+)?|a|an|one|two|three|four|half)\s*(g|grams?|kg|kilograms?|ml|millilitres?|l|litres?|cups?|tbsp|tablespoons?|tsp|teaspoons?|slices?|pieces?|servings?)?\s+(?:of\s+)?(.+)$/i);
  if (!match) {
    return preserveUnknown
      ? { name: normalized, quantity: '', unit: '' }
      : { name: normalized, quantity: '1', unit: 'serving' };
  }
  const quantity = WORD_NUMBERS[match[1].toLocaleLowerCase('en')] ?? match[1];
  const rawUnit = match[2]?.toLocaleLowerCase('en');
  return { name: match[3].trim().replace(/^an?\s+/i, ''), quantity, unit: rawUnit ? UNIT_ALIASES[rawUnit] ?? rawUnit : inferUnit(match[1]) };
}

function inferUnit(value: string) {
  return /^(?:a|an|one|two|three|four)$/i.test(value) ? 'piece' : 'serving';
}

export type MealDescriptionDraft = { items: ParsedMealPart[]; exclusions: string[] };

export function previewMealDescription(description: string): MealDescriptionDraft {
  const exclusions: string[] = [];
  const items: ParsedMealPart[] = [];
  const clauses = description
    .replace(/^\s*(?:(?:for (?:breakfast|lunch|dinner|a snack)[,:]?\s*)?(?:i (?:ate|had)|i've (?:eaten|had)|we (?:ate|had))\s+)/i, '')
    .replace(/\s+for (?:breakfast|lunch|dinner|a snack)\s*[.!]?\s*$/i, '')
    .replace(/(\d),(?=\d+\s*(?:g|kg|ml|l|cup|tbsp|tsp)\b)/gi, '$1.')
    .split(/[,;\n]|\.(?=\s|$)/);
  for (const clause of clauses) {
    const [included, ...excluded] = clause.split(/\b(?:no|without|sonder)\s+/i);
    const splitFoods = (value: string) => value.split(/\s+(?:and|plus|with|or|en)\s+/i).map((part) => part.trim()).filter(Boolean);
    items.push(...splitFoods(included).map((part) => parsePart(part, true)));
    exclusions.push(...excluded.flatMap(splitFoods));
  }
  return { items: items.slice(0, 12), exclusions: exclusions.slice(0, 12) };
}

function compareFoodName(value: string) {
  return value.trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/s\b/gu, '');
}

function withoutPreparation(value: string) {
  return compareFoodName(value)
    .replace(/\b(?:boiled|cooked|raw|steamed|roasted|grilled|baked|fried|poached|dry|uncooked)\b/g, '')
    .trim().replace(/\s+/g, ' ');
}

export function reconcileMealDescription(local: MealDescriptionDraft, assisted: MealDescriptionDraft) {
  const exclusions = [...new Set([...local.exclusions, ...assisted.exclusions].map((item) => item.toLowerCase()))];
  const excluded = new Set(exclusions.map(compareFoodName));
  const items = local.items
    .filter((item) => !excluded.has(compareFoodName(item.name)))
    .map((item) => {
      const matches = assisted.items.filter((part) => withoutPreparation(part.name) === withoutPreparation(item.name));
      if (matches.length !== 1 || compareFoodName(matches[0].name) !== compareFoodName(item.name)) return item;
      return { ...item, name: matches[0].name };
    });
  return { items, exclusions };
}
