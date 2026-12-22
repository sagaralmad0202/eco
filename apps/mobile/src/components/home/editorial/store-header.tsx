import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { useOpenSearch } from '@/hooks/use-open-search';
import { productsApi, type CategoryNode } from '@/services/products-api';

import { EditorialHeader } from './editorial-header';
import { EditorialMenu } from './editorial-menu';

/** The kit's white header (product, checkout) with its menu, plus a back arrow beside the menu icon. */
export function StoreHeader({ back }: { back: { label: string; onPress: () => void } }) {
  const router = useRouter();
  const openSearch = useOpenSearch();
  const { user, isAuthenticated, logout } = useAuth();
  const { cartCount } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);
  const openMenu = () => {
    setMenuOpen(true);
    if (!departments.length) productsApi.listCategoryTree().then(setDepartments).catch(() => {});
  };
  return (
    <>
      <EditorialHeader
        white
        back={back}
        cartCount={cartCount}
        onOpenMenu={openMenu}
        onSearch={openSearch}
        onOpenBag={() => router.push(isAuthenticated ? '/bag' : '/login')}
      />
      <EditorialMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        departments={departments}
        isAuthenticated={isAuthenticated}
        user={user}
        onLogout={() => void logout()}
      />
    </>
  );
}
