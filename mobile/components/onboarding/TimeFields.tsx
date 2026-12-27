import { Text, View } from 'react-native';
import { palette, type } from '@luminary/design-system';
import type { WorkHours } from '@/lib/trackerPreferences';
import { SelectField } from './SelectField';

const times = Array.from({ length: 96 }, (_, i) => String(Math.floor(i / 4)).padStart(2, '0') + ':' + String(i % 4 * 15).padStart(2, '0'));
export function ClockField({ label, value, onChange }: { label: string; value?: string; onChange: (value: string) => void }) {
  const options = [...new Set(value ? [...times, value] : times)].sort().map((time) => ({ value: time, label: time }));
  return <SelectField stacked label={label} value={value} options={options} filter="clock" onChange={onChange} />;
}

export function Hours({ value, change }: { value: WorkHours; change: (hours: WorkHours) => void }) {
  return <>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}><ClockField label="Start time" value={value.start} onChange={(start) => change({ ...value, start })} /></View>
      <View style={{ flex: 1 }}><ClockField label="End time" value={value.end} onChange={(end) => change({ ...value, end })} /></View>
    </View>
    {value.start >= value.end && <Text style={[type.bodySm, { color: value.start === value.end ? palette.error : palette.onSurfaceVariant }]}>
      {value.start === value.end ? 'Choose different start and end times.' : 'Ends the next day.'}
    </Text>}
  </>;
}
