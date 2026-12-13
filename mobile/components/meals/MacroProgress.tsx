import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';

type MacroProgressProps = {
  label: string;
  value: number;
  target: number | null;
  color: string;
  unit?: string;
};

export function MacroProgress({ label, value, target, color, unit = 'g' }: MacroProgressProps) {
  const animatedValue = useRef(new Animated.Value(0)).current;
  const progress = target && target > 0 ? Math.min(1, value / target) : 0;

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (!active) return;
      if (reduceMotion) {
        animatedValue.setValue(progress);
        return;
      }
      Animated.timing(animatedValue, {
        toValue: progress,
        duration: 450,
        useNativeDriver: false,
      }).start();
    });
    return () => {
      active = false;
      animatedValue.stopAnimation();
    };
  }, [animatedValue, progress]);

  const width = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
    extrapolate: 'clamp',
  });

  const amount = Math.round(value);
  const maximum = target == null ? null : Math.round(target);
  const amountLabel = maximum == null ? `${amount} ${unit}` : `${amount} of ${maximum} ${unit}`;

  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole={maximum == null ? undefined : 'progressbar'}
      accessibilityLabel={label}
      accessibilityValue={maximum == null ? { text: amountLabel } : { min: 0, max: maximum, now: Math.min(maximum, amount), text: amountLabel }}
    >
      <View style={styles.copy}>
        <Text style={[type.labelSm, styles.label]}>{label}</Text>
        <Text style={[type.labelSm, styles.value]}>{amountLabel}</Text>
      </View>
      {maximum != null ? (
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { backgroundColor: color, width }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  copy: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm },
  label: { color: palette.onSurfaceVariant },
  value: { color: palette.onSurface },
  track: { height: 6, overflow: 'hidden', borderRadius: radii.pill, backgroundColor: palette.surfaceContainerHighest },
  fill: { height: 6, borderRadius: radii.pill },
});
