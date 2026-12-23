import { Platform, Share } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import { activeMealsUser, useMealsStore } from '@/stores/useMealsStore';
import { useProductionStore } from '@/stores/useProductionStore';
import { useTrackerPreferences } from '@/stores/useTrackerPreferences';

export async function saveRecordsCopy() {
  const state = useProductionStore.getState();
  const food = activeMealsUser(useMealsStore.getState());
  const content = JSON.stringify({
    format: 'luminary-records',
    version: 1,
    exportedAt: new Date().toISOString(),
    preferences: useTrackerPreferences.getState().values,
    meals: food?.meals ?? [], mealPlans: food?.plans ?? [],
    habits: state.habits, workouts: state.workoutLogs, workoutPlans: state.workoutPlans,
    expenses: state.expenses, recordedIncome: state.incomeReceipts, bills: state.monthlyBills,
    savingsGoals: state.savingGoals, savingsContributions: state.savingContributions,
    tasks: state.dailyTasks, notes: state.quickNotes, mood: state.moodCheckins,
    journal: state.journalEntries.filter((entry) => !entry.deletedAt),
  }, null, 2);
  const filename = 'luminary-' + new Date().toISOString().slice(0, 10) + '.json';
  if (Platform.OS === 'web') {
    const href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    return true;
  }
  if (Platform.OS === 'android') {
    const access = await StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!access.granted) return false;
    const file = await StorageAccessFramework.createFileAsync(access.directoryUri, filename, 'application/json');
    await StorageAccessFramework.writeAsStringAsync(file, content);
    return true;
  }
  const file = new File(Paths.cache, filename);
  file.write(content);
  const result = await Share.share({ url: file.uri });
  if (file.exists) file.delete();
  return result.action === Share.sharedAction;
}
