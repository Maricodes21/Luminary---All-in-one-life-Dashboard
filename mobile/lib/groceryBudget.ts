import { localDateKey } from './meals/dates';

export type GroceryAllowance = { limitCents: number; period: 'week' | 'month' };
export type GroceryPrice = { packQuantity: number; priceCents: number; onHand: number; recordedOn: string };

type Purchase = { amount: number; grocery?: boolean; transactionDate: string };
type RequiredItem = { id: string; quantity: number };

export function groceryRemaining(allowance: GroceryAllowance, purchases: readonly Purchase[], day: string) {
  const start = new Date(day + 'T12:00:00');
  if (allowance.period === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  else start.setDate(1);
  const end = new Date(start);
  if (allowance.period === 'week') end.setDate(end.getDate() + 7);
  else end.setMonth(end.getMonth() + 1);
  const from = localDateKey(start);
  const until = localDateKey(end);
  const spentCents = purchases.filter((item) => item.grocery && item.transactionDate >= from && item.transactionDate < until && item.transactionDate <= day)
    .reduce((total, item) => total + Math.round(item.amount * 100), 0);
  return allowance.limitCents - spentCents;
}

export function estimateGroceries(items: readonly RequiredItem[], prices: Readonly<Record<string, GroceryPrice>>) {
  let knownCents = 0;
  let missing = 0;
  for (const item of items) {
    const price = prices[item.id];
    const toBuy = Math.max(0, item.quantity - (price?.onHand ?? 0));
    if (!toBuy) continue;
    if (!price || price.packQuantity <= 0) {
      missing++;
      continue;
    }
    knownCents += Math.ceil(toBuy / price.packQuantity) * price.priceCents;
  }
  return { knownCents, missing };
}

export function formatRand(cents: number) {
  return (cents / 100).toLocaleString('en-ZA', { style: 'currency', currency: 'ZAR' });
}
