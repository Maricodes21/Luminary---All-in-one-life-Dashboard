/** Core onboarding and optional music and health setup. */

import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, radii, type } from '@luminary/design-system';
import { ONBOARDING_STEPS, type OnboardingStep } from '@/lib/authRouting';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

const STEPS = ONBOARDING_STEPS;
const coreSteps = ['account', 'profile', 'goals', 'habits', 'personality', 'ready'] as const;

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.surface },
        animation: 'slide_from_right',
      }}
    >
      {STEPS.map((name) => (
        <Stack.Screen key={name} name={name} />
      ))}
    </Stack>
  );
}

/** Rendered inside each onboarding screen at the top — imported per-screen. */
export function OnboardingProgress({ step }: { step: OnboardingStep }) {
  const insets = useSafeAreaInsets();
  const setCurrentStep = useOnboardingStore((state) => state.setCurrentStep);
  const currentIndex = coreSteps.findIndex((key) => key === step);

  useEffect(() => setCurrentStep(step), [setCurrentStep, step]);

  if (step === 'welcome') return <View style={{ paddingTop: insets.top }} />;
  if (currentIndex < 0) return (
    <Text style={[type.bodySm, styles.counter, { paddingTop: insets.top + spacing.sm }]}>Optional setup</Text>
  );
  return (
    <View style={{ paddingTop: insets.top + spacing.sm }}>
      <Text style={[type.bodySm, styles.counter]}>Step {currentIndex + 1} of {coreSteps.length}</Text>
      <View style={styles.progressBar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {coreSteps.map((s, i) => (
        <View
          key={s}
          style={[
            styles.dot,
            i <= currentIndex ? styles.dotActive : styles.dotInactive,
          ]}
          accessibilityElementsHidden
        />
      ))}
      </View>
    </View>
  );
}

const DOT_SIZE = 6;

const styles = StyleSheet.create({
  counter: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, color: palette.onSurfaceVariant },
  progressBar: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  dot: {
    flex: 1,
    height: DOT_SIZE,
    borderRadius: radii.pill,
  },
  dotActive: {
    backgroundColor: palette.primary,
  },
  dotInactive: {
    backgroundColor: palette.surfaceContainerHighest,
  },
});
