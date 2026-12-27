import { useEffect, useState, type CSSProperties } from 'react';
import { palette, radii, spacing } from '@luminary/design-system';
import { toLocalDateValue } from '@/lib/forms/assistedInputs';
import type { DateFieldProps } from './DateField';

export type { DateFieldProps } from './DateField';

export function DateField({ label, value, onChange, maximumDate, minimumDate }: DateFieldProps) {
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const min = minimumDate && toLocalDateValue(minimumDate);
  const max = maximumDate && toLocalDateValue(maximumDate);
  return (
    <label style={styles.label}>
      {label}
      <input
        type="date"
        value={draft}
        min={min}
        max={max}
        aria-invalid={!!error}
        style={styles.input}
        onChange={(event) => {
          const input = event.currentTarget;
          const next = input.value;
          setDraft(next);
          if (!input.validity.valid) {
            setError(input.validationMessage);
            return;
          }
          setError('');
          onChange(next);
        }}
      />
      {error ? <span role="alert">{error}</span> : null}
    </label>
  );
}

const styles: Record<'label' | 'input', CSSProperties> = {
  label: {
    display: 'grid',
    gap: spacing.xs,
    minWidth: 0,
    color: palette.onSurfaceVariant,
    fontSize: 13,
  },
  input: {
    boxSizing: 'border-box',
    width: '100%',
    minWidth: 0,
    minHeight: 48,
    font: 'inherit',
    fontSize: 16,
    paddingInline: spacing.md,
    color: palette.onSurface,
    backgroundColor: palette.surfaceContainerLow,
    colorScheme: 'light',
    border: `1px solid ${palette.outlineVariant}`,
    borderRadius: radii.sm,
  },
};
