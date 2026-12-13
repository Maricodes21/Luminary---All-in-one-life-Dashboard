/**
 * Screen 7 of 10 — Goals.
 * Multi-select, max 5. Selection seeds the habit suggestions on the next screen.
 */

import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, radii, type as t } from '@luminary/design-system';
import { useOnboardingStore, GOAL_OPTIONS } from '@/stores/useOnboardingStore';
import { OnboardingProgress } from './_layout';

const MAX_GOALS = 5;

export default function GoalsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { goals: saved, setGoals } = useOnboardingStore();
  const [selected, setSelected] = useState<string[]>(saved ?? []);
  const [custom, setCustom] = useState('');

  function toggle(goal: string) {
    setSelected((prev) => {
      if (prev.includes(goal)) return prev.filter((g) => g !== goal);
      if (prev.length >= MAX_GOALS) return prev;
      return [...prev, goal];
    });
  }

  function advance() {
    const customGoal = custom.trim();
    const next = customGoal && selected.length < MAX_GOALS && !selected.some((goal) => goal.toLowerCase() === customGoal.toLowerCase())
      ? [...selected, customGoal] : selected;
    if (next.length === 0) return;
    setGoals(next);
    router.push('/onboarding/habits');
  }

  const atMax = selected.length >= MAX_GOALS;
  const canContinue = selected.length > 0 || custom.trim().length > 0;
  const options = [...new Set([...GOAL_OPTIONS, ...selected])];

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom + spacing.xl }]}>
      <OnboardingProgress step="goals" />

      <View style={styles.header}>
        <Text accessibilityRole="header" style={[t.headlineLg, styles.headline]}>What are you working toward?</Text>
        <Text style={[t.bodyMd, styles.sub]}>
          Pick up to {MAX_GOALS}, or write your own.
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.grid}>
        {options.map((goal) => {
          const active = selected.includes(goal);
          const disabled = !active && atMax;
          return (
            <Pressable
              key={goal}
              onPress={() => toggle(goal)}
              disabled={disabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active, disabled }}
              accessibilityLabel={goal}
              style={[
                styles.chip,
                active && styles.chipActive,
                disabled && styles.chipDisabled,
              ]}
            >
              <Text
                style={[
                  t.bodyMd,
                  { color: active ? palette.onPrimary : disabled ? palette.onSurfaceVariant : palette.onSurface },
                ]}
              >
                {goal}
              </Text>
            </Pressable>
          );
        })}
        </View>
        {!atMax ? <TextInput accessibilityLabel="Your own goal" value={custom} onChangeText={setCustom}
          placeholder="Your own goal" placeholderTextColor={palette.onSurfaceVariant}
          maxLength={80} style={[t.bodyMd, styles.input]} /> : null}
      </ScrollView>

      <View style={styles.actions}>
        <Pressable
          onPress={advance}
          disabled={!canContinue}
          accessibilityRole="button"
          accessibilityLabel="Continue to habits"
          style={({ pressed }) => [
            styles.primaryBtn,
            !canContinue && { opacity: 0.4 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={[t.titleMd, { color: palette.onPrimary }]}>Continue</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  headline: { color: palette.onSurface },
  sub: { color: palette.onSurfaceVariant },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  input: { minHeight: spacing['2xl'], color: palette.onSurface, backgroundColor: palette.surfaceContainerHigh, borderRadius: radii.sm, paddingHorizontal: spacing.md },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  chip: {
    minHeight: spacing['2xl'],
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerHigh,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipActive: {
    backgroundColor: palette.primary,
  },
  chipDisabled: {
    opacity: 0.4,
  },
  actions: { paddingHorizontal: spacing.lg },
  primaryBtn: {
    backgroundColor: palette.primary,
    borderRadius: radii.xl,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
});
