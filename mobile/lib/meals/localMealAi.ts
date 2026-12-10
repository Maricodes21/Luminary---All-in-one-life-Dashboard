import { z } from 'zod';
import { supabase } from '../supabase';
import type { MealDescriptionDraft } from './descriptionParser';

export type RecipePriority = 'variety' | 'quick' | 'protein' | 'pantry';
type RecipeCandidate = {
  id: string;
  name: string;
  minutes: number;
  proteinGrams: number;
  matchingIngredients: number;
};

const nameSchema = z.string().trim().min(1).max(100);
const descriptionSchema = z.object({
  items: z.array(z.object({
    name: nameSchema,
    amount: z.number().finite().positive().max(100000).nullable(),
    unit: z.enum(['g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp', 'piece', 'slice', 'serving', 'bowl', 'handful']).nullable(),
  }).strict()).min(1).max(12),
  exclusions: z.array(nameSchema).max(12),
}).strict();
const rankingSchema = z.object({ rankedIds: z.array(z.string().max(100)).max(8) }).strict();

function endpoint() {
  try {
    const url = new URL(process.env.EXPO_PUBLIC_LUMINARY_MEALS_AI_URL ?? '');
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
    if (url.username || url.password || url.search || url.hash ||
        (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))) return null;
    return url.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function mealAiAvailable() {
  return endpoint() !== null;
}

async function request(task: 'describe' | 'rank', input: unknown, signal?: AbortSignal) {
  const base = endpoint();
  if (!base) throw new Error('Meal AI is not connected to this build.');
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error('Sign in to try meal AI.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 15000);
  try {
    const response = await fetch(`${base}/v1/meals/${task}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Meal AI could not finish this request.');
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function describeWithMealAi(description: string, signal?: AbortSignal): Promise<MealDescriptionDraft> {
  const result = descriptionSchema.parse(await request('describe', { description }, signal));
  return {
    items: result.items.map(({ name, amount, unit }) => ({
      name, quantity: amount == null ? '' : String(amount), unit: unit ?? '',
    })),
    exclusions: result.exclusions,
  };
}

export async function rankWithMealAi(
  candidates: RecipeCandidate[],
  priority: RecipePriority,
  signal?: AbortSignal,
) {
  return rankingSchema.parse(await request('rank', { candidates, priority }, signal)).rankedIds;
}
