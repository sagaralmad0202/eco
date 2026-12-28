import api, { API_BASE_URL, PASSWORD_TIMEOUT_MS, setAccessToken } from "./api";

const withPassword = { timeout: PASSWORD_TIMEOUT_MS };

/**
 * Where the browser goes to start a social sign-in. return_url brings it back to
 * this site's /oauth/callback afterwards, so a sign-in started on localhost (or a
 * preview deploy) finishes there rather than on the backend's default site.
 */
export function oauthStartUrl(provider) {
  const returnUrl = `${window.location.origin}/oauth/callback`;
  return `${API_BASE_URL}/auth/oauth/${provider}?return_url=${encodeURIComponent(returnUrl)}`;
}

export const authApi = {
  /**
   * Register a new user account.
   * @param {Object} userData - { fullName, email, password, phone }
   * @returns {Promise<Object>} Backend response data { user, accessToken, refreshToken }
   */
  async register(userData) {
    const response = await api.post("/auth/register", userData, withPassword);
    return response.data;
  },

  /**
   * Log in an existing user.
   * @param {Object} credentials - { email, password }
   * @returns {Promise<Object>} Backend response data { user, accessToken, refreshToken }
   */
  async login(credentials) {
    const response = await api.post("/auth/login", credentials, withPassword);
    return response.data;
  },

  /**
   * Fetch current authenticated user profile.
   * @returns {Promise<Object>} { user }
   */
  async getMe() {
    // Asked again for four minutes: a server that was asleep usually starts within a
    // minute, but it has taken more than three, and giving up earlier would show a
    // signed-in shopper as signed out.
    const response = await api.get("/auth/me", { retry: { retries: 6, patienceMs: 240_000 } });
    return response.data;
  },

  /**
   * Refresh the access and refresh token pair.
   *
   * The refresh token is carried by the httpOnly cookie that the browser
   * attaches automatically (withCredentials: true on the axios instance).
   * Never read it from localStorage or send it in the request body.
   *
   * @returns {Promise<Object>} Backend response data { accessToken, refreshToken }
   */
  async refresh() {
    const response = await api.post("/auth/refresh", {});
    return response.data;
  },

  /**
   * Revoke the current session on the server.
   *
   * The refresh token is carried by the httpOnly cookie. The backend reads
   * it from the cookie and revokes the matching database row. If no cookie
   * is present (e.g. expired), the backend falls back to the bearer token's
   * identity and revokes all sessions for that user.
   *
   * @returns {Promise<Object>} { success, message }
   */
  async logout() {
    const response = await api.post("/auth/logout", {});
    return response.data;
  },

  /**
   * Request a password reset link.
   *
   * Always resolves for any syntactically valid email, whether or not an
   * account exists — the backend answers identically on purpose so this
   * endpoint cannot be used to discover who has an account. Do not add any
   * caller-side branching that would undo that.
   *
   * @param {Object} payload - { email }
   * @returns {Promise<Object>} { success, message }
   */
  async forgotPassword({ email }) {
    const response = await api.post("/auth/forgot-password", { email });
    return response.data;
  },

  /**
   * Complete a password reset using the token from the emailed link.
   *
   * On success every existing session for that account is revoked server-side,
   * so the user must log in again with the new password.
   *
   * @param {Object} payload - { token, password }
   * @returns {Promise<Object>} { success, message }
   */
  async resetPassword({ token, password }) {
    const response = await api.post("/auth/reset-password", { token, password }, withPassword);
    return response.data;
  },

  /**
   * Change the password of the signed-in shopper. The server ends every session
   * and answers with a new one for this browser.
   *
   * @param {Object} payload - { currentPassword, newPassword }
   * @returns {Promise<Object>} { success, message }
   */
  async changePassword({ currentPassword, newPassword }) {
    const response = await api.post("/auth/change-password", { currentPassword, newPassword }, withPassword);
    setAccessToken(response.data.data.accessToken);
    return response.data;
  },

  /**
   * Swap the one-time code from a social-login redirect for real tokens.
   *
   * The backend's OAuth callback redirects here with ?code=; that code is
   * single-use, expires in minutes, and is the ONLY thing that ever appears
   * in a URL — access/refresh tokens arrive in this POST's response body.
   *
   * @param {string} code - one-time exchange code from /oauth/callback
   * @returns {Promise<Object>} { user, accessToken, refreshToken }
   */
  async exchangeOAuthCode(code) {
    const response = await api.post("/auth/oauth/exchange", { code });
    return response.data;
  },
};

export default authApi;
