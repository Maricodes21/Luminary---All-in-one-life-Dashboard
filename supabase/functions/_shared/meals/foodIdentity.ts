const aliases = new Map([
  ['brinjal', 'aubergine'],
  ['baby marrow', 'courgette'],
  ['mielie meal', 'maize meal'],
  ['mieliemeal', 'maize meal'],
  ['robot pepper', 'sweet pepper'],
  ['rockmelon', 'cantaloupe'],
]);

function words(value: string): string[] {
  return value.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

export function localFoodQuery(value: string) {
  const term = words(value).join(' ');
  return aliases.get(term) ?? value.trim();
}

// Compare whole ingredient words and the food at the start of a composition
// name. "Eggs, whole, boiled" outranks noodles that contain egg.
export function compositionMatchScore(name: string, query: string) {
  const tokens = words(localFoodQuery(query));
  if (!tokens.length) return 0;
  const candidate = words(name);
  const matches = (term: string, source: string[]) =>
    source.includes(term) || source.includes(term + 's') ||
    (term === 'cooked' && source.some((word) => ['boiled', 'steamed', 'roasted', 'baked', 'fried', 'grilled'].includes(word)));
  if (!tokens.every((token) => matches(token, candidate))) return 0;
  if (candidate.join(' ') === tokens.join(' ')) return 1000;
  if (tokens.every((token, index) => token === candidate[index])) return 700;
  const main = words(name.split(',')[0]);
  const headMatches = tokens.filter((token) => matches(token, main)).length;
  const whole = candidate.includes('whole') ? 15 : 0;
  return 250 + 80 * headMatches + whole;
}

export function canonicalGtin(value: string): string | null {
  const code = value.trim();
  if (!/^(?:\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return null;
  const sum = [...code.slice(0, -1)].reverse().reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1),
    0,
  );
  return (10 - sum % 10) % 10 === Number(code.at(-1)) ? code.padStart(14, '0') : null;
}

export function expandUpcE(value: string): string | null {
  if (!/^[01]\d{7}$/.test(value)) return null;
  const [numberSystem, a, b, c, d, e, selector, check] = value;
  let expanded;
  if ('012'.includes(selector)) expanded = numberSystem + a + b + selector + '0000' + c + d + e + check;
  else if (selector === '3') expanded = numberSystem + a + b + c + '00000' + d + e + check;
  else if (selector === '4') expanded = numberSystem + a + b + c + d + '00000' + e + check;
  else expanded = numberSystem + a + b + c + d + e + '0000' + selector + check;
  return canonicalGtin(expanded) ? expanded : null;
}
