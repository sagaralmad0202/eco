import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { KitButton } from '@/components/auth/kit-auth';
import { KitFormScreen, KitPageTitle } from '@/components/auth/kit-form-screen';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { ProfileDetails } from '@/components/profile/profile-details';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useBackTo } from '@/hooks/use-back-to';
import { useAppTheme } from '@/theme';

/** Profile (Figma 973:15747): the shopper's photo, name and details to edit. */
export default function ProfileDetailsScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const goBack = useBackTo(useLocalSearchParams<{ from?: string }>().from === '/settings' ? '/settings' : '/profile');
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isAuthenticated && user) return <ProfileDetails key={user.id} user={user} onBack={goBack} />;
  return (
    <KitFormScreen backLabel="Back to my account" onBack={goBack} bottomInset={false}>
      <KitPageTitle>Profile</KitPageTitle>
      <View style={{ marginTop: s(28) }}>
        {isLoading ? (
          <ActivityIndicator style={{ marginTop: s(40) }} color={colors.editorial.muted} accessibilityLabel="Loading your profile" />
        ) : (
          <View style={{ gap: s(24) }}>
            <Text style={[headingFace, { color: colors.editorial.body, fontSize: fs(14), textAlign: 'center' }]}>Sign in to see your profile.</Text>
            <KitButton label="Sign in" onPress={() => router.push('/login')} />
          </View>
        )}
      </View>
    </KitFormScreen>
  );
}
