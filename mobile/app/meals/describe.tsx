import { Redirect } from 'expo-router';

export default function DescribeMealScreen() {
  return <Redirect href={{ pathname: '/meals/manual', params: { describe: '1' } }} />;
}
