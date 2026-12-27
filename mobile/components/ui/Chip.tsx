import { Pressable, Text, StyleSheet, ViewStyle } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';

export type ChipProps = {
  label: string;
  selected?: boolean;
  accent?: string; // tint when selected; defaults to primary.
  onPress?: () => void;
  disabled?: boolean;
  style?: ViewStyle;
};

export function Chip({ label, selected = false, accent = palette.primary, onPress, disabled = false, style }: ChipProps) {
  const isDisabled = disabled || !onPress;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: isDisabled }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: selected ? accent : palette.surface,
          borderColor: accent,
        },
        isDisabled && styles.disabled,
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      <Text style={[type.bodySm, { color: selected ? palette.onPrimary : palette.onSurface, fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 42, justifyContent: 'center', borderRadius: radii.pill,
    borderWidth: 1,
  },
  disabled: { opacity: 0.62 },
});
