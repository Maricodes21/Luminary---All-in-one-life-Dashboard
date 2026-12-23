import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { palette, spacing, type } from '@luminary/design-system';

export function useLocalClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function DayArc({ now }: { now: Date }) {
  const fraction = (now.getHours() * 60 + now.getMinutes()) / 1440;
  const x = 16 + fraction * 288;
  const y = 42 - 28 * 4 * fraction * (1 - fraction);
  const clock = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return (
    <View style={styles.arc} accessible accessibilityLabel={'Local time ' + clock}>
      <Svg accessibilityElementsHidden viewBox="0 0 320 58" width="100%" height={spacing['3xl']}>
        <Path d="M16 42 Q160 -14 304 42" stroke={palette.outline} strokeWidth={1.3} strokeDasharray="3 5" fill="none" />
        <Path d={'M16 42 Q' + (16 + 144 * fraction) + ' ' + (42 - 56 * fraction) + ' ' + x + ' ' + y}
          stroke={palette.primaryDim} strokeWidth={1.8} fill="none" />
        <Path d="M2 45h23m-18-1a6 6 0 0 1 12 0M13 34v-4M3 36l3 3m17-3-3 3"
          stroke={palette.primary} strokeWidth={1.3} strokeLinecap="round" fill="none" />
        <Path d="M304 36a8 8 0 1 0 12 9 9 9 0 0 1-12-9Z"
          stroke={palette.primary} strokeWidth={1.3} strokeLinejoin="round" fill="none" />
        <Circle cx={x} cy={y} r={8} fill={palette.primaryContainer} />
        <Circle cx={x} cy={y} r={5} fill={palette.sun} />
      </Svg>
      <Text style={[type.titleMd, styles.time]}>{clock}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  arc: { marginVertical: spacing.sm, alignItems: 'center' },
  time: { color: palette.onSurface },
});
