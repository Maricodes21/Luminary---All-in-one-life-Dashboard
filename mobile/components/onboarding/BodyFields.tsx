import { SelectField } from './SelectField';

export const weightGoals = [{ value: 'lose', label: 'Lose weight' }, { value: 'maintain', label: 'Maintain weight' }, { value: 'lean', label: 'Gain muscle · lean bulk' }, { value: 'gain', label: 'Gain weight · bulk' }] as const;
function measurements(first: number, last: number, unit: string, current: string) {
  const options = Array.from({ length: last - first + 1 }, (_, i) => String(i + first));
  if (Number(current) > first && Number(current) < last && !options.includes(current)) options.push(current);
  return options.sort((a,b) => Number(a) - Number(b)).map((value) => ({ value, label: value + ' ' + unit }));
}

export function BodyField({ field, value, onChange }: {
  field: 'weight' | 'height' | 'age'; value: string; onChange: (value: string) => void;
}) {
  const range = field === 'age' ? measurements(20, 120, 'years', value) : field === 'weight' ?
    measurements(20, 500, 'kg', value) : measurements(80, 260, 'cm', value);
  return <SelectField stacked={field !== 'age'} label={field === 'age' ? 'Age in years' : field === 'weight' ? 'Weight (kg)' : 'Height (cm)'}
    value={value} filter={field === 'age' ? 'integer' : 'decimal'} options={range} onChange={onChange} />;
}
