import { useEffect, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import PageSkeleton from "../components/skeletons/PageSkeleton";
import { useAppDispatch } from "../redux/hooks";
import {
  exchangeOAuthCode,
  clearLoginState,
} from "../redux/slices/authSlice";
import { consumeReturnPath, loginPathFor } from "../utils/authRedirect";

/**
 * Seamless OAuth callback handler.
 * Swaps one-time code for session tokens and immediately redirects to home.
 */
export default function OAuthCallback() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    const code = searchParams.get("code");
    const errorParam = searchParams.get("error");

    if (errorParam) {
      toast.error(errorParam);
      navigate(loginPathFor(consumeReturnPath()), { replace: true });
      return;
    }

    if (!code) {
      toast.error("Social login did not complete. Please try again.");
      navigate(loginPathFor(consumeReturnPath()), { replace: true });
      return;
    }

    dispatch(exchangeOAuthCode({ code }))
      .unwrap()
      .then(() => {
        toast.success("Logged in successfully! Welcome back.");
        dispatch(clearLoginState());
        navigate(consumeReturnPath() || "/", { replace: true });
      })
      .catch((err) => {
        console.error("OAuth exchange failed:", err);
        const msg =
          typeof err === "string"
            ? err
            : err?.message || "Social login failed. Please try again.";
        toast.error(msg);
        dispatch(clearLoginState());
        navigate(loginPathFor(consumeReturnPath()), { replace: true });
      });
  }, [dispatch, searchParams, navigate]);

  return <PageSkeleton />;
}
