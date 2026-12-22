import { useState, type ReactNode, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, type ScrollView, StyleSheet, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { FormScrollView } from '@/components/ui/form-scroll-view';
import { EditorialFooter } from '@/components/home/editorial/editorial-footer';
import { EditorialHeader } from '@/components/home/editorial/editorial-header';
import { EditorialMenu } from '@/components/home/editorial/editorial-menu';
import { useEditorialLayout } from '@/components/home/editorial/primitives';
import { KitHeader } from '@/components/orders/kit-header';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { productsApi, type CategoryNode } from '@/services/products-api';
import { darkColors, ThemeScope, useAppTheme } from '@/theme';
import { useOpenSearch } from '@/hooks/use-open-search';

type EditorialPageProps = {
  children: ReactNode;
  /** Shows a back arrow in place of the menu, search and bag (beside the menu on dark and white pages). */
  back?: { label: string; onPress: () => void };
  /** The kit's dark pages: always dark, with the usual footer below. */
  dark?: boolean;
  /** The kit's plain white pages (blog): white page and header, with the back arrow beside the menu. */
  white?: boolean;
  footer?: boolean;
  scrollRef?: Ref<ScrollView>;
};

/** A kit reading page: header with menu, search and bag, a centred column, then the footer. */
export function EditorialPage({ children, back, dark = false, white = false, footer = true, scrollRef }: EditorialPageProps) {
  const router = useRouter();
  const openSearch = useOpenSearch();
  const focused = useIsFocused();
  const { colors, isDark } = useAppTheme();
  const { width } = useEditorialLayout();
  const { user, isAuthenticated, logout } = useAuth();
  const { cartCount } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);

  const fullHeader = dark || white;
  const openMenu = () => {
    setMenuOpen(true);
    if (!departments.length) productsApi.listCategoryTree().then(setDepartments).catch(() => {});
  };
  const inScope = (content: ReactNode) => (dark ? <ThemeScope scheme="dark">{content}</ThemeScope> : content);

  return (
    <View style={[styles.flex, { backgroundColor: dark ? darkColors.editorial.night : white ? colors.editorial.sheet : colors.editorial.page }]}>
      {focused ? <StatusBar style={dark || isDark ? 'light' : 'dark'} /> : null}
      {inScope(
        back && !fullHeader ? (
          <KitHeader backLabel={back.label} onBack={back.onPress} />
        ) : (
          <EditorialHeader
            flat={dark}
            white={white}
            back={back}
            cartCount={cartCount}
            onOpenMenu={openMenu}
            onSearch={openSearch}
            onOpenBag={() => router.push(isAuthenticated ? '/bag' : '/login')}
          />
        ),
      )}
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <FormScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          {inScope(<View style={[styles.column, { width }]}>{children}</View>)}
          {footer ? <EditorialFooter /> : null}
        </FormScrollView>
      </KeyboardAvoidingView>
      {back && !fullHeader ? null : (
        <EditorialMenu
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          departments={departments}
          isAuthenticated={isAuthenticated}
          user={user}
          onLogout={() => void logout()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'space-between' },
  column: { alignSelf: 'center' },
});
