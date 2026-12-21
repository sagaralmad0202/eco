import { API_BASE_URL, authStorage, authApi } from './auth-api';

export interface ApiErrorResponse {
  message: string;
  status?: number;
  // The API sends { field: "email", message } (422 VALIDATION_ERROR).
  fieldErrors?: Array<{ field?: string; path?: string[]; message: string }>;
  raw?: any;
}

let isRefreshing = false;
let refreshPromise: Promise<boolean> | null = null;

async function tryRefreshToken(): Promise<boolean> {
  if (!authStorage.getRefreshToken()) return false;
  if (isRefreshing && refreshPromise) return refreshPromise;

  isRefreshing = true;
  refreshPromise = (async () => {
    try {
      await authApi.refreshSession();
      return true;
    } catch {
      return false;
    } finally {
      isRefreshing = false;
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function rawApiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'Accept': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const token = authStorage.getAccessToken();
  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const method = options.method || 'GET';
  console.log(`📡 [NETWORK REQ] ${method} ${url}`);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      signal: options.signal ?? controller.signal,
    });
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error('The request timed out. Check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  console.log(`✅ [NETWORK RES] ${response.status} ${method} ${url}`);

  const contentType = response.headers.get('content-type');
  let data: any = null;
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    let message = 'An unexpected error occurred. Please try again.';
    let fieldErrors: any = null;

    if (data && typeof data === 'object') {
      // Validation errors are 422 (they were 400). Nothing here branches on
      // the status: fields come from the body, so both work. Prefer the new
      // envelope { error: { code, message, details } }, fall back to the
      // legacy top-level fields older API builds send.
      const envelope = data.error && typeof data.error === 'object' ? data.error : null;
      if (envelope?.message || data.message) {
        message = envelope?.message ?? data.message;
      }
      const validationDetails = Array.isArray(envelope?.details)
        ? envelope.details
        : Array.isArray(data.details)
          ? data.details
          : data.errors;
      if (Array.isArray(validationDetails)) {
        fieldErrors = validationDetails;
      }
    } else if (typeof data === 'string' && data) {
      message = data;
    }

    const error: any = new Error(message);
    error.status = response.status;
    error.data = data;
    error.fieldErrors = fieldErrors;
    error.code = envelopeCode(data);
    throw error;
  }

  return data as T;
}

/** Stable machine-readable code ("VALIDATION_ERROR", "RATE_LIMITED"), if sent. */
function envelopeCode(data: any): string | null {
  return data && typeof data === 'object' && data.error && typeof data.error === 'object'
    ? data.error.code ?? null
    : null;
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  await authStorage.initialize();

  try {
    return await rawApiRequest<T>(endpoint, options);
  } catch (error: any) {
    // On 401, try refreshing the access token and retry once.
    if (error?.status === 401 && authStorage.getRefreshToken()) {
      console.log('🔄 [API] Access token expired, attempting refresh...');
      const refreshed = await tryRefreshToken();
      if (refreshed) {
        console.log('✅ [API] Token refreshed, retrying request...');
        return rawApiRequest<T>(endpoint, options);
      }
      console.log('❌ [API] Token refresh failed');
    }
    throw error;
  }
}

export default apiRequest;
