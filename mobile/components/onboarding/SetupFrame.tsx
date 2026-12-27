import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radii, type } from '@luminary/design-system';
import { Icon } from '@/components/ui';

export function SetupFrame({ title, step, subtitle, onBack, skip, footer, children }: {
  title: string; step: number; subtitle?: string; onBack?: () => void; skip?: ReactNode; footer: ReactNode; children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[styles.column, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.top}>
        {onBack && <Pressable accessibilityRole="button" accessibilityLabel="Previous step" onPress={onBack} style={styles.back}>
          <Icon name="back" size={20} />
        </Pressable>}
        <Text style={[type.headlineMd, styles.brand]}>Luminary</Text>
        {skip}
      </View>
      <View style={styles.progress}>{Array.from({ length: 5 }, (_, i) =>
        <View key={i} style={[styles.segment, i <= step && styles.active]} />)}</View>
      <ScrollView key={step} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content} style={styles.scroll}>
        {step < 5 && <Text style={[type.titleMd, styles.ink]}>{['Work', 'Meals', 'Workouts', 'Habits', 'Budget'][step]} · {step + 1} of 5</Text>}
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[type.displayMd, styles.title]}>{title}</Text>
          {subtitle ? <Text style={[type.bodyLg, styles.subtitle]}>{subtitle}</Text> : null}
        </View>
        {children}
      </ScrollView>
      <View style={styles.footer}>{footer}</View>
    </View>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.surface },
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, minHeight: 48 },
  brand: { flex: 1, color: palette.primary },
  back: { width: 36, minHeight: 44, justifyContent: 'center', marginLeft: -6 },
  progress: { flexDirection: 'row', gap: 5, marginHorizontal: 20, marginVertical: 10 },
  segment: { flex: 1, height: 7, backgroundColor: palette.surfaceContainer, borderRadius: radii.pill },
  active: { backgroundColor: palette.primary },
  scroll: { flex: 1 },
  content: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 22, gap: 14 },
  heading: { gap: 6, paddingVertical: 4 },
  title: { color: palette.primary, fontSize: 33, lineHeight: 38, letterSpacing: -1.15 },
  ink: { color: palette.primary },
  subtitle: { color: palette.onSurfaceVariant },
  footer: { paddingHorizontal: 16, paddingTop: 8, gap: 6 },
});
