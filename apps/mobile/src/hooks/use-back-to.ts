import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/**
 * Back navigation for a hidden tab screen. The tab navigator's own back goes to
 * Home ("firstRoute"), so the header's back button and Android's back gesture
 * both return to `target` instead, while this screen is focused.
 */
export function useBackTo(target: Href) {
  const router = useRouter();

  const latest = useRef(target);
  useEffect(() => {
    latest.current = target;
  });

  const goBack = useCallback(() => router.navigate(latest.current), [router]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack();
        return true;
      });
      return () => subscription.remove();
    }, [goBack]),
  );

  return goBack;
}
