import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, type } from '@luminary/design-system';

import { Icon } from '@/components/ui/Icon';

export function MealScreen({ title, subtitle, children, action, footer }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={styles.root}>
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm, paddingBottom: footer ? spacing.md : insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/meals')} style={styles.back} accessibilityRole="button" accessibilityLabel="Go back"><Icon name="back" size={20} /></Pressable>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[type.headlineMd, { color: palette.onSurface }]}>{title}</Text>
          {subtitle ? <Text style={[type.bodySm, { color: palette.onSurfaceVariant }]} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
      {children}
    </ScrollView>
    {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  footer: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.xs },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  back: { width: spacing['2xl'], height: spacing['2xl'], alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0 },
  action: { minWidth: 40, minHeight: 40, alignItems: 'flex-end', justifyContent: 'center' },
});
