import { Pressable, StyleSheet, Text, View } from 'react-native';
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
    <View style={styles.days}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', gap: 2 },
  day: { flex: 1, minWidth: 0, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xs, borderRadius: radii.md },
  active: { backgroundColor: palette.primary },
  activeText: { color: palette.action, fontWeight: '800' },
  text: { color: palette.onSurface },
});
