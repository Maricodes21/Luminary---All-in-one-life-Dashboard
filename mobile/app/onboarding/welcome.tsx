/**
 * Screen 1 of 10 — Welcome.
 * Animated entrance. No data collected here.
 */

import { useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, radii, type as t } from '@luminary/design-system';
import { OnboardingProgress } from './_layout';
import { InstallLuminaryCard } from '@/components/web/InstallLuminaryCard';

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom + spacing.xl }]}>
      <OnboardingProgress step="welcome" />

      <Animated.View style={[styles.content, { opacity, transform: [{ translateY }] }]}>
        <Text style={[t.displayLg, styles.headline]}>
          Make room for{'\n'}the day ahead.
        </Text>
        <Text style={[t.bodyLg, styles.sub]}>
          Plan your days and keep meals, movement, habits and spending together.
        </Text>
      </Animated.View>

      <View style={styles.actions}>
        <InstallLuminaryCard />
        <Pressable
          onPress={() => router.push('/onboarding/account')}
          accessibilityRole="button"
          accessibilityLabel="Create account"
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={[t.titleMd, { color: palette.onAction }]}>Create account</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push({ pathname: '/onboarding/account', params: { mode: 'sign-in' } })}
          accessibilityRole="button"
          style={styles.secondaryBtn}
        >
          <Text style={[t.titleMd, { color: palette.primary }]}>Sign in</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: palette.surface,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    gap: spacing.md,
  },
  headline: {
    color: palette.onSurface,
  },
  sub: {
    color: palette.onSurfaceVariant,
  },
  actions: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  primaryBtn: {
    backgroundColor: palette.action,
    borderRadius: radii.xl,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  secondaryBtn: { minHeight: spacing['2xl'], alignItems: 'center', justifyContent: 'center' },
});
