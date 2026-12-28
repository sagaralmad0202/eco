import { useCallback, useRef, useState } from "react";
import toast from "react-hot-toast";

import { useAppDispatch, useAppSelector } from "../redux/hooks";
import {
  selectIsInWishlist,
  selectIsWishlistPending,
  toggleWishlistItem,
} from "../redux/slices/wishlistSlice";
import productsApi from "../services/productsApi";
import { useLocation, useNavigate } from "react-router-dom";
import { selectIsAuthenticated, selectIsAuthInitialized } from "../redux/slices/authSlice";
import { loginPathFor, toPath } from "../utils/authRedirect";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function useWishlistToggle(product) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const isAuthInitialized = useAppSelector(selectIsAuthInitialized);
  // While the id of a product known only by its address is looked up. Everything
  // after that, showing the heart at once and taking it back, is in the store.
  const [isResolving, setIsResolving] = useState(false);
  const [found, setFound] = useState({ slug: null, id: null });
  const isUpdatingRef = useRef(false);

  const identity =
    product && typeof product === "object"
      ? product
      : { id: product, productId: product };
  const suppliedId = identity.productId || identity.id || null;
  const slug = identity.slug || identity.handle || null;
  const productName = identity.name || null;
  const directProductId = UUID_PATTERN.test(String(suppliedId ?? ""))
    ? suppliedId
    : null;
  const savedProductId = useAppSelector((state) => {
    if (directProductId) return directProductId;

    const saved = state.wishlist.items.find(
      (item) =>
        (slug && (item.slug === slug || item.handle === slug)) ||
        (productName && item.name === productName) ||
        item.productId === suppliedId,
    );
    return saved?.productId ?? null;
  });
  const productId = directProductId || savedProductId || (slug && found.slug === slug ? found.id : null);

  const isLiked = useAppSelector(selectIsInWishlist(productId)) || isResolving;
  const isPending = useAppSelector(selectIsWishlistPending(productId)) || isResolving;

  const toggle = useCallback(async () => {
    // Prevent duplicate API calls while a wishlist request is already in progress
    if (isUpdatingRef.current || isPending) {
      return false;
    }

    // A wishlist belongs to an account. Guests are asked to sign in and come
    // straight back to this page afterwards.
    if (isAuthInitialized && !isAuthenticated) {
      toast("Sign in to save items to your wishlist.", { id: "wishlist-sign-in" });
      navigate(loginPathFor(toPath(location)), { state: { from: location } });
      return false;
    }

    isUpdatingRef.current = true;
    try {
      let resolvedProductId = productId;
      if (!resolvedProductId && slug) {
        setIsResolving(true);
        try {
          const response = await productsApi.getBySlug(slug);
          resolvedProductId = response?.data?.id ?? null;
        } catch (error) {
          if (productName) {
            try {
              const response = await productsApi.list({
                search: productName,
                limit: 10,
              });
              const exactMatch = response?.items?.find(
                (item) => item.name === productName,
              );
              resolvedProductId = exactMatch?.id ?? null;
            } catch {
              resolvedProductId = null;
            }
          }

          if (!resolvedProductId) {
            toast.error(error?.message ?? "Could not find this product.");
            return false;
          }
        } finally {
          setIsResolving(false);
        }
      }

      if (!resolvedProductId) {
        toast.error("Could not find this product.");
        return false;
      }
      if (resolvedProductId !== productId) setFound({ slug, id: resolvedProductId });

      const action = await dispatch(toggleWishlistItem(resolvedProductId));

      if (toggleWishlistItem.rejected.match(action)) {
        toast.error(
          action.payload?.requiresAuth
            ? "Sign in to save items to your wishlist."
            : (action.payload?.message ?? "Could not update your wishlist."),
        );
        return false;
      }

      return true;
    } catch (error) {
      toast.error(error?.message ?? "Could not update your wishlist.");
      return false;
    } finally {
      isUpdatingRef.current = false;
    }
  }, [dispatch, isAuthInitialized, isAuthenticated, isPending, location, navigate, productId, productName, slug]);

  return { isLiked, isPending, toggle };
}
