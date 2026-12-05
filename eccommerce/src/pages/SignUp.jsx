import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import {
  signupUser,
  clearSignupState,
  selectSignupState,
} from "../redux/slices/authSlice";
// The Google button is a full-page navigation: the backend owns the OAuth flow.
import { oauthStartUrl } from "../services/authApi";
import { rememberReturnPath, resolveReturnPath } from "../utils/authRedirect";

const POPPINS = { fontFamily: '"Poppins", "Poppins Fallback", sans-serif' };

function ConsentCheckbox({ id, checked, onChange, required = false, children }) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 text-sm leading-5 text-neutral-700 dark:text-neutral-300"
      style={POPPINS}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        required={required}
        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-neutral-900 dark:accent-neutral-100"
      />
      <span>{children}</span>
    </label>
  );
}

export default function SignUp() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  // Where the shopper was before being asked to sign in.
  const returnTo = resolveReturnPath(location, searchParams);
  const dispatch = useAppDispatch();
  const { loading, error, success } = useAppSelector(selectSignupState);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  // India's DPDP Act: the notice is accepted by a clear action, children need a
  // parent's consent (so eco is 18+), and marketing is a separate, optional choice.
  const [confirmAdult, setConfirmAdult] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  useEffect(() => {
    if (location.state?.email) {
      setEmail(location.state.email);
    }
  }, [location.state]);

  useEffect(() => {
    dispatch(clearSignupState());
    return () => {
      dispatch(clearSignupState());
    };
  }, [dispatch]);

  useEffect(() => {
    if (success) {
      toast.success("Account created successfully!");
      dispatch(clearSignupState());
      navigate(returnTo || "/", { replace: true });
    }
  }, [success, navigate, dispatch, returnTo]);

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!email.trim() || !password) {
      toast.error("Please enter email and password.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    if (!confirmAdult) {
      toast.error("Confirm you are 18 or older to create an account.");
      return;
    }

    if (!acceptPrivacy) {
      toast.error("Accept the Privacy Notice to create an account.");
      return;
    }

    const payload = {
      fullName: fullName.trim() || email.split("@")[0] || "User",
      email: email.trim().toLowerCase(),
      password,
      confirmPassword,
      acceptPrivacy: true,
      confirmAdult: true,
      marketingOptIn,
    };

    dispatch(signupUser(payload));
  };

  return (
    <div className="nc-PageSignUp relative">
      <div className="signup-container">
        <div className="signup-content">
          <h1 className="signup-heading">Sign up</h1>

          <div className="signup-form-wrapper">
            {/* Global API Error Alert Banner */}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm">
                {typeof error === "string" ? error : error.message || "Signup failed. Please try again."}
              </div>
            )}

            {/* Social Login Buttons */}
            <div className="signup-social-grid">
              {/* Google */}
              <a href={oauthStartUrl("google")} onClick={() => rememberReturnPath(returnTo)} className="signup-social-btn" id="signup-google-btn">
                <svg
                  className="signup-social-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <path
                    d="M21.8055 10.0415H21V10H12V14H17.6515C16.827 16.3285 14.6115 18 12 18C8.6865 18 6 15.3135 6 12C6 8.6865 8.6865 6 12 6C13.5295 6 14.921 6.577 15.9805 7.5195L18.809 4.691C17.023 3.0265 14.634 2 12 2C6.4775 2 2 6.4775 2 12C2 17.5225 6.4775 22 12 22C17.5225 22 22 17.5225 22 12C22 11.3295 21.931 10.675 21.8055 10.0415Z"
                    fill="#FFC107"
                  />
                  <path
                    d="M3.15283 7.3455L6.43833 9.755C7.32733 7.554 9.48033 6 11.9998 6C13.5293 6 14.9208 6.577 15.9803 7.5195L18.8088 4.691C17.0228 3.0265 14.6338 2 11.9998 2C8.15883 2 4.82783 4.1685 3.15283 7.3455Z"
                    fill="#FF3D00"
                  />
                  <path
                    d="M12.0002 22C14.5832 22 16.9302 21.0115 18.7047 19.404L15.6097 16.785C14.5719 17.5742 13.3039 18.001 12.0002 18C9.39916 18 7.19066 16.3415 6.35866 14.027L3.09766 16.5395C4.75266 19.778 8.11366 22 12.0002 22Z"
                    fill="#4CAF50"
                  />
                  <path
                    d="M21.8055 10.0415H21V10H12V14H17.6515C17.2571 15.1082 16.5467 16.0766 15.608 16.7855L15.6095 16.7845L18.7045 19.4035C18.4855 19.6025 22 17 22 12C22 11.3295 21.931 10.675 21.8055 10.0415Z"
                    fill="#1976D2"
                  />
                </svg>
                <span className="signup-social-text">Continue with Google</span>
              </a>
              {/* Signing in with Google creates an account the first time. */}
              <p className="text-center text-xs leading-5 text-neutral-500 dark:text-neutral-400" style={POPPINS}>
                By continuing with Google, you confirm you are 18 or older and agree to the{" "}
                <Link
                  to="/privacy"
                  target="_blank"
                  rel="noopener"
                  className="font-medium text-neutral-700 underline underline-offset-2 dark:text-neutral-200"
                >
                  Privacy Notice
                </Link>
                .
              </p>
            </div>

            {/* OR Divider */}
            <div className="signup-divider">
              <div className="signup-divider-line"></div>
              <span className="signup-divider-text">OR</span>
              <div className="signup-divider-line"></div>
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleSubmit} className="signup-form" id="signup-form">
              <div className="signup-field">
                <label htmlFor="signup-email" className="signup-label">
                  Email
                </label>
                <input
                  id="signup-email"
                  type="email"
                  className="relative block w-full appearance-none rounded-full px-[calc(--spacing(3.5)-1px)] py-[calc(--spacing(2.5)-1px)] text-base/6 text-zinc-950 placeholder:text-zinc-500 sm:text-sm/6 dark:text-white border border-line-control data-hover:border-neutral-500 dark:data-hover:border-neutral-400 bg-transparent dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 data-invalid:border-red-500 data-invalid:data-hover:border-red-500 dark:data-invalid:border-red-500 dark:data-invalid:data-hover:border-red-500 data-disabled:border-zinc-950/20 dark:data-disabled:border-white/15 dark:data-disabled:bg-white/[2.5%] dark:data-hover:data-disabled:border-white/15 dark:[color-scheme:dark] shadow-sm"
                  placeholder="example@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="signup-field">
                <label htmlFor="signup-password" className="signup-label">
                  Password
                </label>
                <div className="signup-password-wrapper">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    className="relative block w-full appearance-none rounded-full px-[calc(--spacing(3.5)-1px)] py-[calc(--spacing(2.5)-1px)] text-base/6 text-zinc-950 placeholder:text-zinc-500 sm:text-sm/6 dark:text-white border border-line-control data-hover:border-neutral-500 dark:data-hover:border-neutral-400 bg-transparent dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 data-invalid:border-red-500 data-invalid:data-hover:border-red-500 dark:data-invalid:border-red-500 dark:data-invalid:data-hover:border-red-500 data-disabled:border-zinc-950/20 dark:data-disabled:border-white/15 dark:data-disabled:bg-white/[2.5%] dark:data-hover:data-disabled:border-white/15 dark:[color-scheme:dark] shadow-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="signup-password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    id="signup-toggle-password"
                  >
                    {showPassword ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="signup-field">
                <label htmlFor="signup-confirm-password" className="signup-label">
                  Confirm Password
                </label>
                <div className="signup-password-wrapper">
                  <input
                    id="signup-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    className="relative block w-full appearance-none rounded-full px-[calc(--spacing(3.5)-1px)] py-[calc(--spacing(2.5)-1px)] text-base/6 text-zinc-950 placeholder:text-zinc-500 sm:text-sm/6 dark:text-white border border-line-control data-hover:border-neutral-500 dark:data-hover:border-neutral-400 bg-transparent dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 data-invalid:border-red-500 data-invalid:data-hover:border-red-500 dark:data-invalid:border-red-500 dark:data-invalid:data-hover:border-red-500 data-disabled:border-zinc-950/20 dark:data-disabled:border-white/15 dark:data-disabled:bg-white/[2.5%] dark:data-hover:data-disabled:border-white/15 dark:[color-scheme:dark] shadow-sm"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="signup-password-toggle"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    id="signup-toggle-confirm-password"
                  >
                    {showConfirmPassword ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3" role="group" aria-label="Age and privacy">
                <ConsentCheckbox id="signup-confirm-adult" checked={confirmAdult} onChange={setConfirmAdult} required>
                  I am 18 or older
                </ConsentCheckbox>
                <ConsentCheckbox id="signup-accept-privacy" checked={acceptPrivacy} onChange={setAcceptPrivacy} required>
                  I agree to the{" "}
                  <Link
                    to="/privacy"
                    target="_blank"
                    rel="noopener"
                    className="font-medium text-neutral-900 underline underline-offset-2 dark:text-white"
                  >
                    Privacy Notice
                  </Link>
                </ConsentCheckbox>
                <ConsentCheckbox id="signup-marketing" checked={marketingOptIn} onChange={setMarketingOptIn}>
                  Send me offers by email, SMS or WhatsApp (optional)
                </ConsentCheckbox>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="signup-submit-btn cursor-pointer disabled:opacity-50"
                id="signup-submit-btn"
              >
                {loading ? "Continuing..." : "Continue"}
              </button>
            </form>

            {/* Sign In Link */}
            <p className="signup-signin-text">
              Already have an account?{" "}
              <Link to="/login" state={returnTo ? { from: returnTo } : undefined} className="signup-signin-link" id="signup-signin-link">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
