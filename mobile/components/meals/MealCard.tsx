import { useEffect, useState } from 'react';
import { Image, type ImageSource } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { Icon, type IconName } from '@/components/ui/Icon';
import type { NutritionValues } from '@/lib/meals/types';

export type MealCardAction = {
  icon: IconName;
  label: string;
  tone?: 'default' | 'primary' | 'danger';
  onPress: () => void;
};

export type MealCardProps = {
  featured?: boolean;
  title: string;
  imageUri?: string;
  imageSource?: ImageSource | number;
  nutrition?: NutritionValues | null;
  detail: string;
  timeLabel?: string;
  onPress?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  actions?: MealCardAction[];
};

export function MealCard({ featured, title, imageUri, imageSource, nutrition, detail, timeLabel, onPress, onEdit, onDelete, actions = [] }: MealCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const suppliedActions = actions.slice(0, 3);
  const visibleActions: MealCardAction[] = suppliedActions.length ? suppliedActions : [
    ...(onEdit ? [{ icon: 'edit' as const, label: `Edit ${title}`, onPress: onEdit }] : []),
    ...(onDelete ? [{ icon: 'trash' as const, label: `Delete ${title}`, onPress: onDelete, tone: 'danger' as const }] : []),
  ];

  useEffect(() => setImageFailed(false), [imageSource, imageUri]);

  return (
    <View style={[styles.card, featured && styles.featured, visibleActions.length > 1 && styles.cardWithActions]}>
      <Pressable onPress={onPress} disabled={!onPress} style={styles.main} accessibilityRole={onPress ? 'button' : undefined}>
        {(imageSource || imageUri) && !imageFailed ? (
          <Image
            source={imageSource ?? { uri: imageUri! }}
            style={styles.image}
            contentFit="cover"
            contentPosition="center"
            cachePolicy="memory-disk"
            recyclingKey={imageUri ?? title}
            transition={100}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View style={[styles.image, styles.imageFallback]}><Icon name="meals" size={23} color={palette.onSurfaceVariant} /></View>
        )}
        <View style={styles.copy}>
          <Text style={[type.titleMd, styles.title]} numberOfLines={2}>{title}</Text>
          <Text style={[type.bodySm, styles.detail]} numberOfLines={2}>{detail}</Text>
          {timeLabel ? (
            <View style={styles.duration}>
              <Icon name="clock" size={14} color={palette.onSurfaceVariant} />
              <Text style={[type.bodySm, styles.detail]}>{timeLabel}</Text>
            </View>
          ) : null}
          <View style={styles.nutrition}>
            {nutritionText(nutrition).map((item) => (
              <Text key={item} style={[type.labelSm, styles.nutritionValue]}>{item}</Text>
            ))}
          </View>
        </View>
      </Pressable>
      {visibleActions.length ? (
        <View style={[styles.actions, visibleActions.length > 1 && styles.actionRow]}>
          {visibleActions.map((action) => <IconButton key={`${action.icon}-${action.label}`} action={action} />)}
        </View>
      ) : null}
    </View>
  );
}

function IconButton({ action }: { action: MealCardAction }) {
  const color = action.tone === 'danger' ? palette.error : action.tone === 'primary' ? palette.primary : palette.onSurfaceVariant;
  return (
    <Pressable onPress={action.onPress} style={styles.iconButton} accessibilityRole="button" accessibilityLabel={action.label} hitSlop={6}>
      <Icon name={action.icon} size={17} color={color} />
    </Pressable>
  );
}

function nutritionText(nutrition?: NutritionValues | null) {
  if (!nutrition) return ['Nutrition pending'];
  return [
    `${Math.round(nutrition.calories)} kcal`,
    nutrition.proteinG == null ? null : `${Math.round(nutrition.proteinG)} g protein`,
    nutrition.carbsG == null ? null : `${Math.round(nutrition.carbsG)} g carbs`,
    nutrition.fatG == null ? null : `${Math.round(nutrition.fatG)} g fat`,
  ].filter((value): value is string => value !== null);
}

const styles = StyleSheet.create({
  featured: { backgroundColor: palette.surfaceContainerHigh, borderRadius: radii.md, padding: spacing.sm },
  card: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    borderBottomWidth: 1,
    borderBottomColor: palette.outlineVariant,
    paddingVertical: 6,
    paddingHorizontal: 2,
    gap: spacing.sm,
  },
  cardWithActions: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  image: { width: 64, aspectRatio: 1, borderRadius: radii.sm, flexShrink: 0 },
  imageFallback: { backgroundColor: palette.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, minHeight: 58, justifyContent: 'center' },
  title: { color: palette.onSurface },
  detail: { color: palette.onSurfaceVariant },
  duration: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  nutrition: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.xs, marginTop: spacing.xs },
  nutritionValue: { color: palette.primary },
  actions: { flexShrink: 0, gap: spacing.xs },
  actionRow: { gap: 0 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: palette.surfaceContainerLow },
});
