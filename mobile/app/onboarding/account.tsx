/**
 * Screen 2 of 10 — Account.
 * Email + password sign-up. ScrollView keeps the button above the keyboard.
 */

import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, radii, type as t } from '@luminary/design-system';
import { supabase } from '@/lib/supabase';
import { OnboardingProgress } from './_layout';

export default function AccountScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const signingIn = mode === 'sign-in';
  const insets = useSafeAreaInsets();

  const [preferredName, setPreferredName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signUp() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('We need an email and password here.');
      return;
    }
    setLoading(true);
    setError(null);

    const { data, error: authError } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { display_name: preferredName.trim().slice(0, 80) } },
    });
    setLoading(false);

    if (authError) {
      const accountExists =
        authError.code === 'user_already_exists' || /already registered/i.test(authError.message);
      setError(
        accountExists ? 'This email already has an account. Sign in below.' : authError.message,
      );
      return;
    }
    if (!data.session) {
      setError('Check your email to confirm your account, then sign in here.');
      return;
    }
    router.replace('/onboarding/setup');
  }

  async function signIn() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('We need an email and password here.');
      return;
    }
    setLoading(true);
    setError(null);

    const { error: authError } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    setLoading(false);

    if (authError) {
      setError(authError.message);
      return;
    }
    // The root auth guard restores any confirmed profile and saved setup step.
    router.replace('/onboarding/setup');
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.surface }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <OnboardingProgress step="account" />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <Text accessibilityRole="header" style={[t.headlineLg, styles.headline]}>{signingIn ? 'Sign in' : 'Create your account'}</Text>

          <View style={styles.fields}>
            {!signingIn ? <View>
              <Text style={[t.labelMd, styles.label]}>Preferred name (optional)</Text>
              <TextInput style={styles.input} value={preferredName} onChangeText={setPreferredName}
                maxLength={80} accessibilityLabel="Preferred name" />
            </View> : null}
            <View>
              <Text style={[t.labelMd, styles.label]}>email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                placeholderTextColor={palette.onSurfaceVariant}
                placeholder="you@example.com"
                accessibilityLabel="Email address"
              />
            </View>
            <View>
              <Text style={[t.labelMd, styles.label]}>password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={signingIn ? 'current-password' : 'new-password'}
                placeholderTextColor={palette.onSurfaceVariant}
                placeholder={signingIn ? undefined : 'At least 8 characters'}
                accessibilityLabel="Password"
              />
            </View>
          </View>

          {error ? <Text style={[t.bodySm, styles.errorText]}>{error}</Text> : null}
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={signingIn ? signIn : signUp}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={signingIn ? 'Sign in' : 'Create account'}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
          >
            {loading ? (
              <ActivityIndicator color={palette.onPrimary} />
            ) : (
              <Text style={[t.titleMd, { color: palette.onPrimary }]}>{signingIn ? 'Sign in' : 'Create account'}</Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => { setError(null); router.setParams({ mode: signingIn ? 'sign-up' : 'sign-in' }); }}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={signingIn ? 'Create an account instead' : 'Sign in to existing account'}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.7 }]}
          >
            <Text style={[t.bodyMd, { color: palette.onSurfaceVariant }]}>
              {signingIn ? 'Create an account instead' : 'Already have an account? Sign in'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.lg,
  },
  headline: { color: palette.onSurface },
  fields: { gap: spacing.md },
  label: {
    color: palette.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    color: palette.onSurface,
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
  },
  errorText: {
    color: palette.error,
  },
  actions: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.sm,
  },
  primaryBtn: {
    backgroundColor: palette.primary,
    borderRadius: radii.xl,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  secondaryBtn: {
    minHeight: spacing['2xl'],
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
});
