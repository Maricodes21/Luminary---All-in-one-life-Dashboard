import { Image } from 'expo-image';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { WorkoutSession } from '@/lib/workoutPlanning';
import { ExerciseVisual } from './ExerciseVisual';

// The approved week and session artwork uses two sheets. Frame the photo regions
// with the same background sizes and positions as the connected prototype.
const week = require('../../assets/exercises/workout-01.png');
const session = require('../../assets/exercises/workout-03.png');
const frames = {
  bench: [session, 3.3, 10.4, .06, .50],
  shoulder: [session, 3.3, 10.4, .06, .629],
  triceps: [session, 3.3, 10.4, .06, .759],
  press: [week, 1.86, 4.69, .95, .3335],
  pull: [week, 5.5, 13.1, .255, .6555],
  ride: [week, 5.5, 13.1, .255, .7635],
} as const;

function exerciseArt(id: string) {
  if (id === 'gym_dumbbell_bench') return frames.bench;
  if (id === 'gym_machine_shoulder_press' || id === 'gym_overhead_press') return frames.shoulder;
  if (id.includes('pushdown')) return frames.triceps;
}

export function WorkoutArt({ workout, visualId, style }: {
  workout?: WorkoutSession; visualId: string; style: ViewStyle;
}) {
  const photo = workout?.category === 'cycling' ? frames.ride
    : workout?.category === 'gym' && /pull|back/i.test(workout.title) ? frames.pull
    : workout?.category === 'gym' && /push|chest|upper|press/i.test(workout.title) ? frames.press
    : exerciseArt(visualId);
  if (!photo) return <ExerciseVisual visualId={visualId} style={style} />;
  const [source, width, height, x, y] = photo;
  return <View style={[style, styles.clip]}>
    <Image accessible={false} alt="" source={source} contentFit="fill" style={{
      position: 'absolute', width: `${width * 100}%`, height: `${height * 100}%`,
      left: `${(1 - width) * x * 100}%`, top: `${(1 - height) * y * 100}%`,
    }} />
  </View>;
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });
