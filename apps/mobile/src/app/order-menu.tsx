import type { Href } from 'expo-router';
import { View } from 'react-native';

import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { useEditorialLayout } from '@/components/home/editorial/primitives';
import { SettingList } from '@/components/profile/setting-list';
import { useAuth } from '@/context/auth-context';
import { useBackTo } from '@/hooks/use-back-to';

/** Orders (Figma 417:615, "Orders"): the whole history, what is still open, and what is on its way. */
export default function OrderMenuScreen() {
  const goBack = useBackTo('/profile');
  const { s } = useEditorialLayout();
  const { isAuthenticated, isLoading } = useAuth();
  const to = (show: 'all' | 'open' | 'shipped'): Href =>
    isAuthenticated || isLoading ? { pathname: '/orders', params: { show } } : '/login';
  return (
    <KitFormScreen backLabel="Back to my account" onBack={goBack} bottomInset={false}>
      <KitPageTitle>Orders</KitPageTitle>
      <View style={{ marginTop: s(6.7) }}>
        <SettingList
          rows={[
            { title: 'Order History', route: to('all') },
            { title: 'Open Items', route: to('open') },
            { title: 'Shipments', route: to('shipped') },
          ]}
        />
      </View>
    </KitFormScreen>
  );
}
