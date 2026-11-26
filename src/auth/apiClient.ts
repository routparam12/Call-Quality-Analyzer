let accessTokenMemory: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onSessionExpiredCallback: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessTokenMemory = token;
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export function setOnSessionExpired(cb: (() => void) | null): void {
  onSessionExpiredCallback = cb;
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        accessTokenMemory = null;
        return null;
      }
      const data = await res.json();
      accessTokenMemory = data.access_token ?? null;
      return accessTokenMemory;
    } catch {
      accessTokenMemory = null;
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiFetch(
  input: string,
  init: RequestInit = {},
  retryOn401 = true
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (accessTokenMemory && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessTokenMemory}`);
  }
  if (
    init.body &&
    typeof init.body === 'string' &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(input, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && !input.includes('/api/auth/login') && !input.includes('/api/auth/refresh')) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      return fetch(input, {
        ...init,
        headers,
        credentials: 'include',
      });
    }
    if (onSessionExpiredCallback) {
      onSessionExpiredCallback();
    }
  }
  return res;
}

export async function apiJson<T>(input: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(input, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      message = err.detail || err.error || message;
    } catch {
      // ignore JSON parse failure
    }
    const error = new Error(message) as Error & { status?: number; headers?: Headers };
    error.status = res.status;
    error.headers = res.headers;
    throw error;
  }
  return res.json() as Promise<T>;
}
