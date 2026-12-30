import { foodWeights, searchPortion } from '@/lib/meals/foodPortions';
import { expandUpcE } from '../../../supabase/functions/_shared/meals/foodIdentity';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radii, spacing, type } from '@luminary/design-system';

import { Icon } from '@/components/ui/Icon';
import { analyzeMealPhoto, lookupBarcode } from '@/lib/meals/search';
import { discardTemporaryMealPhoto, retainMealPhoto } from '@/lib/meals/photos';
import type { FoodSearchResult } from '@/lib/meals/types';
import { useCameraReviewStore } from '@/stores/useCameraReviewStore';
import { useAuthStore } from '@/stores/useAuthStore';

export default function MealCameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    mode?: string;
    purpose?: string;
    returnId?: string;
    returnName?: string;
    returnCalories?: string;
    returnProtein?: string;
    returnCarbs?: string;
    returnFat?: string;
    returnQuantity?: string;
    returnUnit?: string;
    returnMealType?: string;
    returnNotes?: string;
    returnProviderId?: string;
    returnWeights?: string;
    returnSource?: string;
  }>();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [analysisConsent, setAnalysisConsent] = useState(false);
  const setAnalysis = useCameraReviewStore((state) => state.setAnalysis);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const barcodeMode = params.mode === 'barcode';
  const attachmentMode = params.purpose === 'attachment';
  const analysisMode = !barcodeMode && !attachmentMode;

  const onBarcode = async ({ data, type }: BarcodeScanningResult) => {
    if (!barcodeMode || scanned || busy) return;
    setScanned(true);
    setBusy(true);
    const code = type === 'upc_e' ? expandUpcE(data) : data;
    const result = code ? await lookupBarcode(code) : null;
    setBusy(false);
    if (result?.requiresLabelReview) {
      Alert.alert('Check the nutrition label', 'The energy values in this listing disagree. Use the values on your pack.', [
        { text: 'Scan again', onPress: () => setScanned(false) },
        { text: 'Enter label', onPress: () => router.replace({
          pathname: '/meals/manual',
          params: { name: result.name, notes: 'Barcode: ' + data },
        }) },
      ]);
    } else if (result) openManual(router, result);
    else
      Alert.alert(
        'Barcode not found',
        'We could not verify this product yet. You can enter the label details manually.',
        [
          { text: 'Scan again', onPress: () => setScanned(false) },
          {
            text: 'Manual entry',
            onPress: () =>
              router.replace({ pathname: '/meals/manual', params: { notes: `Barcode: ${data}` } }),
          },
        ],
      );
  };

  const takePhoto = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    let temporaryUri: string | null = null;
    try {
      const photo = await camera.current.takePictureAsync({
        base64: attachmentMode ? false : true,
        quality: 0.62,
        skipProcessing: false,
      });
      if (!photo) return;
      if (attachmentMode) {
        if (!userId) throw new Error('A signed-in user is required to attach a meal photo.');
        const imageUri = await retainMealPhoto(userId, photo.uri);
        router.replace({
          pathname: '/meals/manual',
          params: {
            id: params.returnId,
            name: params.returnName ?? '',
            calories: params.returnCalories ?? '',
            protein: params.returnProtein ?? '',
            carbs: params.returnCarbs ?? '',
            fat: params.returnFat ?? '',
            quantity: params.returnQuantity ?? '1',
            unit: params.returnUnit ?? 'serving',
            mealType: params.returnMealType,
            notes: params.returnNotes,
            providerId: params.returnProviderId,
            weights: params.returnWeights,
            source: params.returnSource,
            imageUri,
          },
        });
        return;
      }
      temporaryUri = photo.uri;
      if (!photo.base64) throw new Error('The camera did not return image data.');
      const analysis = await analyzeMealPhoto(photo.base64);
      setAnalysis(analysis);
      router.replace('/meals/camera-review');
    } catch (error) {
      Alert.alert(
        'Could not use this photo',
        'The photo was not kept. You can retry or add the ingredients yourself.',
      );
      console.warn(
        '[meals] Camera analysis failed',
        error instanceof Error ? error.message : error,
      );
    } finally {
      if (temporaryUri) {
        try {
          await discardTemporaryMealPhoto(temporaryUri);
        } catch (error) {
          console.warn(
            '[meals] Temporary analysis photo cleanup failed',
            error instanceof Error ? error.message : error,
          );
        }
      }
      setBusy(false);
    }
  };

  if (analysisMode && !analysisConsent) {
    return (
      <View
        style={[
          styles.consent,
          { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <View style={styles.consentIcon}>
          <Icon name="sparkles" size={26} color={palette.primary} />
        </View>
        <Text style={[type.headlineMd, { color: palette.onSurface }]}>
          Suggest visible ingredients
        </Text>
        <Text style={[type.bodyMd, styles.consentCopy]}>
          Take a photo and Luminary will suggest only the ingredients it can see. You can edit every
          suggestion before using it.
        </Text>
        <View style={styles.privacyCard}>
          <Icon name="lock" size={18} color={palette.primary} />
          <Text style={[type.bodySm, styles.privacyCopy]}>
            The photo is sent for this analysis, then deleted from the app. It is not added to your
            meal log.
          </Text>
        </View>
        <Pressable
          onPress={() => setAnalysisConsent(true)}
          style={styles.permissionButton}
          accessibilityRole="button"
        >
          <Text style={[type.labelMd, { color: palette.onPrimary }]}>Use photo analysis</Text>
        </Pressable>
        <Pressable
          onPress={() => router.replace('/meals/manual')}
          style={styles.manualButton}
          accessibilityRole="button"
        >
          <Text style={[type.labelMd, { color: palette.primary }]}>Add ingredients myself</Text>
        </Pressable>
      </View>
    );
  }

  if (!permission)
    return (
      <View style={styles.permission}>
        <ActivityIndicator color={palette.primary} />
      </View>
    );
  if (!permission.granted) {
    return (
      <View style={[styles.permission, { paddingTop: insets.top + spacing.xl }]}>
        <Icon name="camera" size={30} color={palette.primary} />
        <Text style={[type.headlineMd, { color: palette.onSurface }]}>Camera access</Text>
        <Text style={[type.bodyMd, styles.permissionCopy]}>
          Luminary uses the camera only for the meal or barcode you choose to scan. Gallery import
          is not used.
        </Text>
        <Pressable onPress={requestPermission} style={styles.permissionButton}>
          <Text style={[type.labelMd, { color: palette.onPrimary }]}>Allow camera</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} style={styles.cancel}>
          <Text style={[type.labelSm, { color: palette.onSurfaceVariant }]}>Not now</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={
          barcodeMode ? { barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] } : undefined
        }
        onBarcodeScanned={barcodeMode ? onBarcode : undefined}
      />
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.roundButton}
          accessibilityLabel="Close camera"
        >
          <Icon name="close" size={20} />
        </Pressable>
        <View style={styles.modeLabel}>
          <Text style={[type.labelMd, { color: palette.onSurface }]}>
            {barcodeMode
              ? 'Align the barcode'
              : attachmentMode
                ? 'Take a meal photo'
                : 'Frame the whole plate'}
          </Text>
        </View>
        <View style={styles.roundButton} />
      </View>
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.lg }]}>
        {busy ? (
          <ActivityIndicator size="large" color={palette.onSurface} />
        ) : barcodeMode ? (
          <Text style={[type.bodyMd, { color: palette.onSurface }]}>Scanning automatically</Text>
        ) : (
          <Pressable
            onPress={takePhoto}
            style={styles.shutter}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
          >
            <View style={styles.shutterInner} />
          </Pressable>
        )}
        {!barcodeMode ? (
          <Text style={[type.bodySm, styles.privacy]}>
            {attachmentMode
              ? 'This photo will be attached to your log.'
              : 'Only visible ingredients are suggested. The photo is deleted after analysis.'}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function openManual(router: ReturnType<typeof useRouter>, result: FoodSearchResult) {
  const serving = searchPortion(result, {});
  const nutrition = serving?.nutrition ?? result.nutrition;
  router.replace({
    pathname: '/meals/manual',
    params: {
      name: result.name,
      quantity: serving?.quantity.toString(),
      unit: serving?.unit,
      weights: JSON.stringify(foodWeights(result)),
      calories: nutrition?.calories?.toString() ?? '',
      protein: nutrition?.proteinG?.toString() ?? '',
      carbs: nutrition?.carbsG?.toString() ?? '',
      fat: nutrition?.fatG?.toString() ?? '',
      imageUri: result.imageUri,
      providerId: result.providerId,
      source: result.source,
    },
  });
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.surface },
  permission: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    backgroundColor: palette.surface,
  },
  permissionCopy: { color: palette.onSurfaceVariant, textAlign: 'center' },
  permissionButton: {
    minHeight: 48,
    justifyContent: 'center',
    backgroundColor: palette.primary,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.xl,
  },
  consent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    backgroundColor: palette.surface,
  },
  consentIcon: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 27,
    backgroundColor: palette.surfaceContainer,
  },
  consentCopy: { color: palette.onSurfaceVariant, textAlign: 'center' },
  privacyCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: palette.surfaceContainerLow,
  },
  privacyCopy: { flex: 1, color: palette.onSurfaceVariant },
  manualButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  cancel: { minHeight: 40, justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: 'rgba(12,14,16,0.72)',
  },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(23,26,28,0.84)',
  },
  modeLabel: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(23,26,28,0.84)',
    borderRadius: radii.sm,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(12,14,16,0.72)',
  },
  shutter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: palette.onSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: palette.onSurface },
  privacy: { color: palette.onSurfaceVariant, textAlign: 'center' },
});
