import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { MealScreen } from '@/components/meals/MealScreen';
import { previewMealDescription, reconcileMealDescription, type MealDescriptionDraft } from '@/lib/meals/descriptionParser';
import { describeWithMealAi, mealAiAvailable } from '@/lib/meals/localMealAi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useMealDescriptionDraft } from '@/stores/useMealDescriptionDraft';

export default function DescribeMealScreen() {
  const router = useRouter();
  const owner = useAuthStore((state) => state.authResolving ? null : state.user?.id ?? null);
  const [description, setDescription] = useState('');
  const [assisted, setAssisted] = useState<MealDescriptionDraft | null>(null);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const raw = previewMealDescription(description);
  const draft = assisted ?? raw;
  const onlineAi = mealAiAvailable();

  useEffect(() => () => request.current?.abort(), [owner]);

  const update = (text: string) => {
    request.current?.abort();
    setDescription(text);
    setAssisted(null);
    setStatus('');
    setPending(false);
  };

  const assist = async () => {
    if (!owner || pending || description.trim().length < 2) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setStatus('');
    try {
      const interpreted = await describeWithMealAi(description, controller.signal);
      if (controller.signal.aborted || useAuthStore.getState().user?.id !== owner) return;
      const next = reconcileMealDescription(raw, interpreted);
      if (!next.items.length) throw new Error('No ingredients left after applying exclusions');
      setAssisted(next);
      setStatus('Review the draft. Confirm each food and amount on the next screen.');
    } catch {
      if (!controller.signal.aborted) setStatus('AI is unavailable. You can continue with the editable draft below.');
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  };

  const review = () => {
    if (!owner || !draft.items.length) return;
    useMealDescriptionDraft.getState().stage({ owner, value: draft });
    router.push({ pathname: '/meals/manual-parts', params: { fromDescription: '1' } });
  };

  return (
    <MealScreen title="Describe your meal" subtitle="Check the foods and portions before logging">
      <TextInput
        value={description}
        onChangeText={update}
        multiline
        maxLength={900}
        textAlignVertical="top"
        placeholder="150 g chicken, one cup rice, 80 g broccoli"
        placeholderTextColor={palette.onSurfaceVariant}
        style={[type.bodyLg, styles.input]}
        accessibilityLabel="Meal description"
      />
      {onlineAi ? (
        <View style={styles.preview}>
          <Text style={[type.bodySm, styles.muted]}>
            Use AI sends this description to the Luminary model service to identify foods, portions and exclusions.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void assist()}
            disabled={pending || !owner || description.trim().length < 2}
            style={styles.secondary}
          >
            <Text style={[type.labelMd, { color: palette.primary }]}>{pending ? 'Reading description…' : 'Use AI to identify foods'}</Text>
          </Pressable>
        </View>
      ) : null}
      {status ? <Text accessibilityRole="alert" style={[type.bodySm, styles.muted]}>{status}</Text> : null}
      {draft.items.length || draft.exclusions.length ? (
        <View style={styles.preview}>
          <Text style={[type.titleMd, styles.title]}>Ingredient draft</Text>
          {draft.items.map((part, index) => (
            <Text key={`${part.name}-${index}`} style={[type.bodyMd, styles.title]}>
              {part.name} · {part.quantity ? [part.quantity, part.unit].filter(Boolean).join(' ') : 'Amount unknown'}
            </Text>
          ))}
          {draft.exclusions.length ? (
            <Text style={[type.bodySm, styles.muted]}>Excluded · {draft.exclusions.join(', ')}</Text>
          ) : null}
        </View>
      ) : null}
      <Pressable
        disabled={!owner || !draft.items.length}
        onPress={review}
        style={[styles.button, (!owner || !draft.items.length) && styles.disabled]}
        accessibilityRole="button"
      >
        <Text style={[type.labelMd, styles.buttonText]}>Review ingredients</Text>
      </Pressable>
    </MealScreen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 140, padding: spacing.md, borderRadius: radii.md, color: palette.onSurface, backgroundColor: palette.surfaceContainer },
  muted: { color: palette.onSurfaceVariant },
  title: { color: palette.onSurface },
  preview: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.md, backgroundColor: palette.surfaceContainerLow },
  secondary: { minHeight: 44, justifyContent: 'center' },
  button: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, backgroundColor: palette.primary },
  disabled: { opacity: 0.45 },
  buttonText: { color: palette.onPrimary },
});
