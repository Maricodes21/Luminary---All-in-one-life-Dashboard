import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';

export type MealsMode = 'today' | 'plan';

export function MealsSegmentedControl({ value, onChange }: { value: MealsMode; onChange: (mode: MealsMode) => void }) {
  return (
    <View style={styles.root} accessibilityRole="tablist">
      {(['today', 'plan'] as const).map((mode) => {
        const active = mode === value;
        return (
          <Pressable key={mode} onPress={() => onChange(mode)} style={[styles.item, active && styles.active]} accessibilityRole="tab" accessibilityState={{ selected: active }}>
            <Text style={[type.titleMd, { color: active ? palette.onPrimary : palette.onSurfaceVariant }]}>{mode === 'today' ? 'Diary' : 'Meal plan'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', backgroundColor: palette.surfaceContainer, borderRadius: radii.sm, padding: 0 },
  item: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm },
  active: { backgroundColor: palette.primary },
});
