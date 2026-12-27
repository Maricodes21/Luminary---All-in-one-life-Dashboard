import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { palette, radii, type } from '@luminary/design-system';
import { ActionSheet, Icon } from '@/components/ui';

export function SelectField<T extends string | number>({ label, value, options, onChange, stacked, filter }: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  stacked?: boolean;
  filter?: 'integer' | 'decimal' | 'clock';
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const close = () => { setOpen(false); setQuery(''); };
  const current = options.find((option) => option.value === value)?.label ?? 'Choose';
  const needle = query.trim().replace(',', '.');
  const choices = open && needle ? options.filter(({ value }) => String(value).startsWith(needle)) : [...options];
  if (open && needle && !choices.some((item) => String(item.value) === needle)) {
    if (filter === 'decimal' && /^\d+(\.\d{1,2})?$/.test(needle) && Number(needle) >= Number(options[0].value) && Number(needle) <= Number(options[options.length - 1].value)) {
      choices.unshift({ value: needle as T, label: needle + (options[0].label.endsWith('kg') ? ' kg' : ' cm') });
    }
    if (filter === 'clock' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(needle)) {
      choices.unshift({ value: needle as T, label: needle });
    }
  }
  const list = open ? choices.map((item) => (
    <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: value === item.value }}
      onPress={() => { onChange(item.value); close(); }} style={[styles.option, value === item.value && styles.selected]}>
      <Text style={[type.bodyLg, styles.ink]}>{item.label}</Text>
      {item.value === value ? <Icon name="check" size={18} /> : null}
    </Pressable>
  )) : null;
  const menu = <>
    {filter === 'decimal' && <Text style={[type.bodySm, styles.ink]}>Choose a value or type a precise measurement.</Text>}
    {filter && <TextInput autoCorrect={false} accessibilityLabel={'Find ' + label} value={query}
      keyboardType={filter === 'clock' ? 'default' : filter === 'integer' ? 'number-pad' : 'decimal-pad'}
      style={[styles.trigger, styles.ink, type.bodyLg, { maxWidth: '100%' }]}
      placeholder={filter === 'clock' ? 'Find or enter HH:MM' : 'Find a value'} placeholderTextColor={palette.onSurfaceVariant}
      onChangeText={setQuery} />}
    {!choices.length && <Text style={[type.bodyMd, styles.ink]}>Choose between {options[0]?.label} and {options[options.length - 1]?.label}.</Text>}
    {list}
  </>;
  return <View style={styles.field}>
    <View style={stacked ? styles.column : styles.row}>
      <Text style={[type.titleLg, styles.ink, !stacked && styles.label]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label + ', ' + current}
        accessibilityState={{ expanded: open }} style={[styles.trigger, stacked && { maxWidth: '100%' }]} onPress={() => setOpen(!open)}>
        <Text style={[type.titleMd, styles.ink, styles.value]}>{current}</Text>
        <View style={styles.arrow}><Icon name="chevron" size={14} /></View>
      </Pressable>
    </View>
    {Platform.OS === 'web' && !filter ? open && <View style={styles.menu}>{list}</View> :
      <ActionSheet visible={open} title={label} onClose={close}>{menu}</ActionSheet>}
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
