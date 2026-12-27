import { View, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { palette } from '@luminary/design-system';

/**
 * Icon abstraction — wrapper over react-native-svg paths.
 *
 * We use bespoke SVG paths so we control stroke/fill weight per the design
 * system's "tactile feel" rule. Swap in @expo/vector-icons later if we want a
 * wider catalog, but the primitive stays.
 *
 * Naming follows semantic intent (home, journal, meals, health, money, lock, sparkles, close)
 * rather than visual shape. Component is named `Icon`, not `Symbol`, because
 * `Symbol` is a built-in JS global and shadowing it bites you eventually.
 */

export type IconName =
  | 'sunrise' | 'briefcase' | 'moon'
  | 'grid' | 'sun' | 'tasks'
  | 'gym' | 'pulse' | 'bike' | 'yoga'
  | 'home'
  | 'journal'
  | 'meals'
  | 'health'
  | 'money'
  | 'lock'
  | 'sparkles'
  | 'close'
  | 'settings'
  | 'plus'
  | 'search'
  | 'camera'
  | 'barcode'
  | 'calendar'
  | 'check'
  | 'clock'
  | 'profile'
  | 'swap'
  | 'receipt'
  | 'trend'
  | 'water'
  | 'book'
  | 'trash'
  | 'chevron' | 'back'
  | 'edit'
  | 'undo'
  | 'heart'
  | 'headphones'
  | 'download';

export type IconProps = {
  name: IconName;
  size?: number;
  color?: string;
  filled?: boolean;
};

// Minimal icon paths. Will graduate to a curated set in Phase 5.
const paths: Record<IconName, () => React.ReactNode> = {
  chevron: () => <Path d="M16 4l-8 8 8 8" stroke="currentColor" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />,
  sunrise: () => <Path d="M2 17h20M6 21h12M6 17a6 6 0 0 1 12 0M2 12h2m16 0h2M12 3v4M4 5l3 3m13-3-3 3" stroke="currentColor" strokeWidth={1.7} fill="none" strokeLinecap="round" />,
  briefcase: () => <Path d="M3 7h18v13H3zM8 7V4h8v3M3 12h18m-10 0v2h2v-2" stroke="currentColor" strokeWidth={1.7} fill="none" strokeLinejoin="round" />,
  moon: () => <Path d="M10 2a10 10 0 1 0 12 12A10 10 0 0 1 10 2Z" stroke="currentColor" strokeWidth={1.7} fill="none" strokeLinejoin="round" />,
  grid: () => <Path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" fill="none" />,
  sun: () => <Path d="M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" fill="none" />,
  tasks: () => <Path d="M3 3h18v18H3zM7 12l3 3 7-7" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" fill="none" />,
  gym: () => <Path d="M2 10v4m3-7v10h3V7zm3 5h8m0-5v10h3V7zm6 3v4" stroke="currentColor" strokeWidth={1.7} fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  pulse: () => <Path d="M1 13h5l3-9 4 16 3-11 2 4h5" stroke="currentColor" strokeWidth={1.7} fill="none" strokeLinejoin="round" />,
  bike: () => <Path d="M9 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0m14 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 16l4-8h7l-5 8H5m6 0L7 5H5m14 11L15 4h3" stroke="currentColor" strokeWidth={1.5} fill="none" strokeLinejoin="round" />,
  yoga: () => <Path d="M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M3 14l6-6h6l6 6m-9-6v7m-6 1c-5 2-1 6 6 3 7 3 11-1 6-3l-6 3-6-3" stroke="currentColor" strokeWidth={1.6} fill="none" strokeLinecap="round" />,
  home: () => (
    <Path
      d="M3 11l9-8 9 8v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2v-9z"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinejoin="round"
    />
  ),
  journal: () => (
    <Path
      d="M5 4a2 2 0 0 1 2-2h11v20H7a2 2 0 0 1-2-2V4zM9 6h7M9 10h7M9 14h5"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  meals: () => (
    <Path
      d="M7 3v8M11 3v8M7 7h4M9 11v10M17 3v18M15 3c3 2.5 3 6.5 0 9"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  health: () => (
    <Path
      d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinejoin="round"
    />
  ),
  money: () => (
    <Path
      d="M3 7h18v10H3zM3 11h18M7 15h2"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinejoin="round"
    />
  ),
  lock: () => (
    <Path
      d="M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinejoin="round"
    />
  ),
  sparkles: () => (
    <Path
      d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4L12 3zM18 14l.9 2.3L21 17l-2.1.7L18 20l-.9-2.3L15 17l2.1-.7L18 14z"
      stroke="currentColor"
      strokeWidth={1.6}
      fill="currentColor"
      strokeLinejoin="round"
    />
  ),
  download: () => (
    <Path
      d="M12 3v12M7 10l5 5 5-5M5 20h14"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  close: () => (
    <Path
      d="M6 6l12 12M18 6L6 18"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  settings: () => (
    <Path
      d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM4 13l-1-1 2-3 1.5.5a7 7 0 0 1 1.2-.7L8 6h4l.3 2.3c.4.2.8.4 1.2.7L15 8.5l2 3-1 1v1l1 1-2 3-1.5-.5c-.4.3-.8.5-1.2.7L12 20H8l-.3-2.3c-.4-.2-.8-.4-1.2-.7L5 17.5l-2-3 1-1v-1z"
      stroke="currentColor"
      strokeWidth={1.8}
      fill="none"
      strokeLinejoin="round"
    />
  ),
  plus: () => (
    <Path
      d="M12 5v14M5 12h14"
      stroke="currentColor"
      strokeWidth={2.2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  search: () => (
    <Path
      d="M10.5 18a7.5 7.5 0 1 1 5.3-2.2L21 21"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  camera: () => (
    <Path
      d="M4 8h3l1.5-2h7L17 8h3v11H4V8zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinejoin="round"
    />
  ),
  barcode: () => (
    <Path
      d="M5 5v14M8 5v14M12 5v14M16 5v14M19 5v14"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  calendar: () => (
    <Path
      d="M5 5h14v15H5zM8 3v4M16 3v4M5 10h14"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  check: () => (
    <Path
      d="M5 12.5l4.2 4L19 7"
      stroke="currentColor"
      strokeWidth={2.2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  clock: () => (
    <Path
      d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  profile: () => (
    <Path
      d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
    />
  ),
  swap: () => (
    <Path
      d="M7 7h11l-3-3M17 17H6l3 3"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  receipt: () => (
    <Path
      d="M7 3h10v18l-2-1.2-2 1.2-2-1.2-2 1.2-2-1.2V3zM9 8h6M9 12h6M9 16h4"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  trend: () => (
    <Path
      d="M4 17l5-5 4 3 7-8M16 7h4v4"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  water: () => (
    <Path
      d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11zM9 15a3 3 0 0 0 3 3"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  book: () => (
    <Path
      d="M5 5.5A2.5 2.5 0 0 1 7.5 3H20v16H7.5A2.5 2.5 0 0 0 5 21V5.5zM5 5.5V21M9 7h7M9 11h6"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  trash: () => (
    <Path
      d="M5 7h14M10 11v6M14 11v6M8 7l1-3h6l1 3M7 7l1 14h8l1-14"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  back: () => (
    <Path
      d="M19 12H5M11 6l-6 6 6 6"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  edit: () => (
    <Path
      d="M5 19l1-4L16 5l3 3L9 18l-4 1zM14 7l3 3"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  undo: () => (
    <Path
      d="M9 7L4 12l5 5M5 12h8a6 6 0 0 1 6 6"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  heart: () => (
    <Path
      d="M12 20s-7-4.2-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.8-7 10-7 10z"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinejoin="round"
    />
  ),
  headphones: () => (
    <Path
      d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1v-5zM20 14h-3v6h2a1 1 0 0 0 1-1v-5z"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
};

export function Icon({ name, size = 22, color = palette.onSurface }: IconProps) {
  return (
    <View style={[styles.root, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" color={color}>
        {paths[name]()}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center' },
});
