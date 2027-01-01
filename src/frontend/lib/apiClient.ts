/**
 * API Client Interceptor
 * Implements Step 1, 2 & 3:
 * - Sends Authorization: Bearer [token]
 * - Auto-refreshes token silently 5 minutes before expiry
 * - Redirects to /login if refresh fails
 */

let inMemoryAccessToken: string | null = null;
let tokenExpiresAt: number = 0; // timestamp in ms

export const setAccessToken = (token: string, expiresInSeconds: number = 3600) => {
  inMemoryAccessToken = token;
  tokenExpiresAt = Date.now() + expiresInSeconds * 1000;
  if (typeof window !== 'undefined') {
    localStorage.setItem('access_token', token);
    localStorage.setItem('token_expires_at', tokenExpiresAt.toString());
  }
};

export const getAccessToken = (): string | null => {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('access_token');
    const exp = localStorage.getItem('token_expires_at');
    if (stored && exp) {
      inMemoryAccessToken = stored;
      tokenExpiresAt = parseInt(exp, 10);
      return inMemoryAccessToken;
    }
  }
  return null;
};

export const clearTokens = () => {
  inMemoryAccessToken = null;
  tokenExpiresAt = 0;
  if (typeof window !== 'undefined') {
    localStorage.removeItem('access_token');
    localStorage.removeItem('token_expires_at');
  }
};

/**
 * Step 3: Silently refresh token if expiring within 5 minutes (300,000 ms)
 */
export const ensureFreshToken = async (): Promise<string | null> => {
  const token = getAccessToken();
  if (!token) return null;

  const fiveMinutesMs = 5 * 60 * 1000;
  const isExpiringSoon = tokenExpiresAt - Date.now() < fiveMinutesMs;

  if (!isExpiringSoon) {
    return token;
  }

  // Token is about to expire, refresh silently
  try {
    const res = await fetch('/api/v1/auth/refresh-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!res.ok) throw new Error('Refresh failed');

    const data = await res.json();
    if (data.session?.access_token) {
      setAccessToken(data.session.access_token, data.session.expires_in || 3600);
      return data.session.access_token;
    }
  } catch (err) {
    clearTokens();
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.clear();
      } catch {}
      window.dispatchEvent(new Event('auth:unauthorized'));
      window.location.href = '/login?expired=true';
    }
    return null;
  }

  return token;
};

/**
 * Intercepted fetch wrapper for all authenticated API calls
 */
export const apiClient = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const token = await ensureFreshToken();

  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401 && typeof window !== 'undefined') {
    clearTokens();
    try {
      sessionStorage.clear();
    } catch {}
    const cookieAuthKeys = ['access_token', 'token', 'auth_token', 'refresh_token', 'sb-access-token'];
    for (const key of cookieAuthKeys) {
      document.cookie = `${key}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    }
    window.dispatchEvent(new Event('auth:unauthorized'));
    const currentPath = window.location.pathname;
    if (!currentPath.startsWith('/login') && !currentPath.startsWith('/auth')) {
      window.location.href = `/login?expired=true&redirect=${encodeURIComponent(currentPath + window.location.search)}`;
    }
  }

  return res;
};
