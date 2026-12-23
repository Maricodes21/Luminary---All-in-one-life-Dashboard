import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, spacing, type } from '@luminary/design-system';

export function WorkspaceScreen({ title, description, action, masthead, children }: { title: string; description?: string; action?: ReactNode; masthead?: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing['2xl'] }]}
      keyboardShouldPersistTaps="handled"
    >
      {masthead ? <View style={styles.headingRow}>{masthead}{action}</View> : null}
      <View style={styles.headingRow}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[type.displayMd, styles.title]}>{title}</Text>
          {description ? <Text style={[type.bodyMd, styles.description]}>{description}</Text> : null}
        </View>
        {masthead ? null : action}
      </View>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, gap: spacing.lg },
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  header: { gap: spacing.xs, flex: 1 },
  title: { color: palette.onSurface },
  description: { color: palette.onSurfaceVariant },
});
