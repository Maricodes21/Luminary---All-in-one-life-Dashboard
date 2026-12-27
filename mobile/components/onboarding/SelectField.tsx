import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { ActionSheet, Icon } from '@/components/ui';

export function SelectField<T extends string | number>({ label, value, options, onChange, stacked }: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  stacked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value)?.label ?? 'Choose';
  const list = open ? options.map((item) => (
    <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: value === item.value }}
      onPress={() => { onChange(item.value); setOpen(false); }} style={[styles.option, value === item.value && styles.selected]}>
      <Text style={[type.bodyLg, styles.ink]}>{item.label}</Text>
      {item.value === value ? <Icon name="check" size={18} /> : null}
    </Pressable>
  )) : null;
  return <View style={styles.field}>
    <View style={stacked ? styles.column : styles.row}>
      <Text style={[type.titleLg, styles.ink, !stacked && styles.label]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label + ', ' + current}
        accessibilityState={{ expanded: open }} style={[styles.trigger, stacked && { maxWidth: '100%' }]} onPress={() => setOpen(!open)}>
        <Text style={[type.titleMd, styles.ink, styles.value]}>{current}</Text>
        <View style={styles.arrow}><Icon name="back" size={17} /></View>
      </Pressable>
    </View>
    {Platform.OS === 'web' ? open && <View style={styles.menu}>{list}</View> :
      <ActionSheet visible={open} title={label} onClose={() => setOpen(false)}>{list}</ActionSheet>}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  column: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { flex: 1 },
  value: { flexShrink: 1, fontSize: 15 },
  ink: { color: palette.primary },
  trigger: { backgroundColor: palette.surfaceContainer, borderRadius: radii.sm, minHeight: 46,
    paddingHorizontal: 9, maxWidth: '66%', flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  arrow: { transform: [{ rotate: '-90deg' }] },
  menu: { backgroundColor: palette.surfaceContainerLow, padding: 6, borderRadius: radii.md },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: radii.sm },
  selected: { backgroundColor: palette.surfaceContainerHigh },
});
