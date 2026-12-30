import type { ReactNode, Ref } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, type } from '@luminary/design-system';

import { Icon } from '@/components/ui/Icon';

export function MealScreen({ title, subtitle, children, action, footer, scrollRef }: { scrollRef?: Ref<ScrollView>; title: string; subtitle?: string; children: ReactNode; action?: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const path = usePathname();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else if (path.startsWith('/meals')) router.replace('/(tabs)/meals');
    else if (path === '/savings' || path === '/grocery-budget') router.replace('/(tabs)/money');
    else if (path === '/reminders' || path === '/tracker-preferences') router.replace('/(tabs)/profile');
    else router.replace('/(tabs)/log');
  };
  return (
    <View style={styles.root}>
    <ScrollView ref={scrollRef} style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm, paddingBottom: footer ? spacing.md : insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Pressable onPress={goBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Go back"><Icon name="back" size={20} /></Pressable>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[type.headlineLg, { color: palette.primary }]}>{title}</Text>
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
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, gap: spacing.md },
  footer: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingTop: spacing.sm, gap: spacing.xs },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  back: { width: 40, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0 },
  action: { minWidth: 40, minHeight: 40, alignItems: 'flex-end', justifyContent: 'center' },
});
