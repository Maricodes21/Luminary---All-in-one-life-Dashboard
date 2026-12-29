import { Icon } from '@/components/ui/Icon';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';
import { shiftDay, weekStart } from '@/lib/growth';
import { localDateKey } from '@/lib/meals/dates';

export function WeekDateStrip({ date, onChange, activity, dates, showRange }: {
  date: string;
  onChange: (date: string) => void;
  dates?: readonly string[];
  showRange?: boolean;
  activity?: ReadonlySet<string>;
}) {
  const selected = new Date(date + 'T12:00:00');
  const index = dates?.indexOf(date) ?? -1;
  const monday = index >= 0 ? shiftDay(selected, -(index % 7)) : weekStart(selected);
  const last = dates?.at(-1);
  const end = last && last < localDateKey(shiftDay(monday, 6)) ? new Date(last + 'T12:00:00') : shiftDay(monday, 6);
  const dayLabel = (day: Date) => day.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  const range = (monday.getMonth() === end.getMonth() ? monday.getDate() : dayLabel(monday)) + '–' + dayLabel(end);
  const previous = dates?.[Math.max(0, index - 7)];
  const next = dates?.[Math.min((dates?.length ?? 1) - 1, index + 7)];
  return (
    <View>
      {showRange && <View style={styles.range}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous plan week" style={styles.arrow}
          disabled={!previous || index < 7} onPress={() => previous && onChange(previous)}>
          {index >= 7 && <Icon name="chevron" size={18} />}
        </Pressable>
        <Text style={[type.titleLg, styles.text]}>{range}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next plan week" style={[styles.arrow, styles.next]}
          disabled={!next || next <= localDateKey(end)} onPress={() => next && onChange(next)}>
          {next && next > localDateKey(end) && <Icon name="chevron" size={18} />}
        </Pressable>
      </View>}
      <View style={styles.days}>
      {Array.from({ length: 7 }, (_, index) => {
        const day = shiftDay(monday, index);
        const key = localDateKey(day);
        if (dates && !dates.includes(key)) return <View key={key} style={styles.day} />;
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
    </View>
  );
}

const styles = StyleSheet.create({
  range: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs },
  arrow: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  next: { transform: [{ rotate: '180deg' }] },
  days: { flexDirection: 'row', gap: 2 },
  day: { flex: 1, minWidth: 0, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xs, borderRadius: radii.md },
  active: { backgroundColor: palette.primary },
  activeText: { color: palette.action, fontWeight: '800' },
  text: { color: palette.onSurface },
});
