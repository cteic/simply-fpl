import { useRouter } from 'expo-router';

import { RecoveryScreen } from '@/components/recovery-screen';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <RecoveryScreen
      testID="screen-not-found"
      title="Page not found"
      message="That link doesn't match anything in SimplyFPL. It may be out of date."
      actions={[{ label: 'Go home', tone: 'primary', onPress: () => router.navigate('/') }]}
    />
  );
}
