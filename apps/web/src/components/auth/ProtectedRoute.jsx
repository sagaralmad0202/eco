import { Navigate, useLocation } from "react-router-dom";
import { useAppSelector } from "../../redux/hooks";
import { loginPathFor, toPath } from "../../utils/authRedirect";
import {
  selectIsAuthenticated,
  selectIsAuthInitialized,
} from "../../redux/slices/authSlice";
import RouteSkeleton from "../skeletons/RouteSkeleton";

export default function ProtectedRoute({ children, fallback }) {
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const isInitialized = useAppSelector(selectIsAuthInitialized);
  const location = useLocation();

  // If auth state is still being initialized / verified on startup, wait with skeleton loader
  if (!isInitialized) return fallback ?? <RouteSkeleton path={location.pathname} />;

  // Once initialization is complete, check if the user is authenticated
  if (!isAuthenticated) {
    return <Navigate to={loginPathFor(toPath(location))} state={{ from: location }} replace />;
  }

  return children;
}
