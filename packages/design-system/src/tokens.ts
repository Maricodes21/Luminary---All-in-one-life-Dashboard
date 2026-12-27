/**
 * Color, spacing, and radius tokens for Luminary.
 *
 * The single source of truth for all visual values. Never inline a color or
 * pixel value in a component — import from here.
 */

export const palette = {
  surface: '#fbf9f4',
  surfaceContainerLowest: '#fffdf8',
  surfaceContainerLow: '#f1f1e8',
  surfaceContainer: '#e8ecdf',
  surfaceContainerHigh: '#e0e7d9',
  surfaceContainerHighest: '#d6e0d1',
  surfaceBright: '#fffdf8',

  primary: '#0c3026',
  primaryDim: '#245346',
  primaryFixed: '#d9f65b',
  primaryContainer: '#e1edbf',
  onPrimary: '#fbf9f4',
  action: '#dcfa55',
  onAction: '#0c3026',

  secondary: '#825010',
  secondaryDim: '#9a631c',
  secondaryContainer: '#f2e4c1',
  tertiary: '#276544',
  tertiaryDim: '#437558',
  tertiaryContainer: '#dce9d8',

  error: '#a0352c',
  errorContainer: '#f5ded7',
  onSurface: '#0c3026',
  onSurfaceVariant: '#45594e',
  onSurfaceInverse: '#fbf9f4',
  outline: '#65796d',
  outlineVariant: '#b8c6b7',
  surfaceTint: '#74866d',
  carbs: '#789d34',
  fats: '#dcae29',
  sun: '#e99c2e',
} as const;

export type PaletteKey = keyof typeof palette;

/**
 * Semantic accent map. Pick by context, not by color name.
 *   accent.morning   → secondary (Sunrise Orange)
 *   accent.focus     → primary   (Focused Blue)
 *   accent.fitness   → tertiary  (Energetic Green)
 *   accent.warning   → error     (restrained red)
 */
export const accent = {
  morning: palette.secondary,
  focus: palette.primary,
  fitness: palette.tertiaryDim,
  warning: palette.error,
} as const;

/**
 * Spacing scale. No intermediates allowed in components.
 * Use named keys (`spacing.md`), never raw pixels.
 */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  '2xl': 48,
  '3xl': 64,
} as const;

export type SpacingKey = keyof typeof spacing;

/**
 * Corner radius scale. Cards mostly use `lg` (20). Buttons `md` (16). Inputs `sm` (12).
 */
export const radii = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export type RadiiKey = keyof typeof radii;

/**
 * Elevation. Drop shadows are forbidden — use these "glow" presets only.
 * Each is a subtle, ambient shadow derived from `surfaceTint`.
 */
export const elevation = {
  none: 'none',
  // Soft lift for floating cards.
  soft: {
    shadowColor: palette.surfaceTint,
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  // Modal-level ambient glow.
  modal: {
    shadowColor: palette.surfaceTint,
    shadowOpacity: 0.06,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
} as const;

/**
 * Glassmorphism preset for nav and floating headers.
 * Apply via BlurView from expo-blur.
 */
export const glass = {
  intensity: 60, // expo-blur intensity
  tint: 'light' as const,
  // Use this background under the BlurView when the platform doesn't support backdrop-filter.
  fallbackBackground: 'rgba(251, 249, 244, 0.94)',
} as const;

/**
 * Ghost border helper. Returns the rgba string for a 15% opacity outline-variant.
 * Use ONLY when surface-shift contrast is insufficient. Never as a 1px sectioning line.
 */
export const ghostBorder = (opacity = 0.15): string => `rgba(101, 121, 109, ${opacity})`;
