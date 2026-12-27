import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { shiftDay, weekStart } from '@/lib/growth';
import { localDateKey } from '@/lib/meals/dates';

export function WeekDateStrip({ date, onChange, activity }: {
  date: string;
  onChange: (date: string) => void;
  activity?: ReadonlySet<string>;
}) {
  const monday = weekStart(new Date(date + 'T12:00:00'));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
      {Array.from({ length: 7 }, (_, index) => {
        const day = shiftDay(monday, index);
        const key = localDateKey(day);
        const active = key === date;
        const logged = activity?.has(key);
        const label = day.toLocaleDateString(undefined, { weekday: 'short' });
        return (
          <Pressable key={key} style={[styles.day, active && styles.active]} onPress={() => onChange(key)}
            accessibilityRole="button" accessibilityState={{ selected: active }}
            accessibilityLabel={day.toLocaleDateString(undefined, { dateStyle: 'full' }) + (logged ? ', activity' : '')}>
            <Text style={[type.labelSm, active ? styles.activeText : styles.text]}>{label}</Text>
            <Text style={[type.titleMd, active ? styles.activeText : styles.text]}>{day.getDate()}</Text>
            {activity ? <Text style={[type.labelSm, active ? styles.activeText : styles.text]}>{logged ? '•' : ' '}</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  days: { gap: spacing.xs },
  day: { minWidth: 40, minHeight: 56, alignItems: 'center', justifyContent: 'center', padding: spacing.xs, borderRadius: radii.sm },
  active: { backgroundColor: palette.surfaceContainer },
  activeText: { color: palette.primary, fontWeight: '800' },
  text: { color: palette.onSurface },
});
