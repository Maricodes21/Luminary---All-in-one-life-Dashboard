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

const errorCopy: Record<string, string> = {
  model_busy: 'Meal AI is busy. Try again in a moment or enter the details below.',
  model_unavailable: 'Meal AI couldn’t finish. Try again or enter the details below.',
  please_retry: 'Meal AI needs a short break. You can still enter the details below.',
  sign_in_required: 'Sign in to use meal AI. You can still enter the details here.',
  preview_access_required: 'Meal AI is limited to preview accounts. You can still enter the details here.',
};

export class MealAiError extends Error {}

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
  if (!base) throw new MealAiError('Meal AI isn’t set up in this build. Enter the details below.');
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new MealAiError(errorCopy.sign_in_required);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  // Leave time for the catalogue to respond even when the runner is cold.
  const timer = setTimeout(abort, 6500);
  try {
    const response = await fetch(`${base}/v1/meals/${task}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const code = typeof result?.error === 'string' ? result.error : '';
      throw new MealAiError(errorCopy[code] ?? 'Meal AI couldn’t finish. You can still enter the details below.');
    }
    return await response.json();
  } catch (error) {
    if (error instanceof MealAiError || signal?.aborted) throw error;
    throw new MealAiError(controller.signal.aborted
      ? 'Meal AI took too long. Try again or enter the details below.'
      : 'Couldn’t reach meal AI. Check your connection or enter the details below.');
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
