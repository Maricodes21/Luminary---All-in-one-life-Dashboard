import { Pressable, StyleSheet, Text } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';

export function GoalButton({ label, onPress, primary = false, disabled = false }: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, primary && styles.primary, (disabled || pressed) && styles.dim]}
    >
      <Text style={[type.titleMd, { color: primary ? palette.onAction : palette.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: spacing['2xl'], justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill },
  primary: { backgroundColor: palette.action },
  dim: { opacity: 0.55 },
});
