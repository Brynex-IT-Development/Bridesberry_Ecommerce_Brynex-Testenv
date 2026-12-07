const SERVER_BASE_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.API_BASE_URL ||
  'http://13.55.190.50:7001';

// In the browser, use relative URLs ('') so Next.js rewrites (/api/:path*) proxy requests cleanly
const BASE_URL =
  typeof window !== 'undefined'
    ? process.env.NEXT_PUBLIC_API_BASE_URL || ''
    : SERVER_BASE_URL;

const TOKEN_KEY = 'jewel_auth_token';
let inMemoryToken = '';
let inFlightRefreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    try {
      const refreshResponse = await fetch(`${BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      if (refreshResponse.ok) {
        const data = await refreshResponse.json();
        const nextToken = typeof data?.accessToken === 'string' ? data.accessToken : '';
        setAccessToken(nextToken);
        return nextToken || null;
      }

      setAccessToken('');
      return null;
    } catch (err) {
      console.error('Failed silent refresh:', err);
      setAccessToken('');
      return null;
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

export function setAccessToken(token: string) {
  inMemoryToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      try {
        localStorage.setItem(TOKEN_KEY, token);
      } catch {}
    } else {
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {}
    }
  }
}

function getAccessToken(): string {
  if (inMemoryToken) return inMemoryToken;
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(TOKEN_KEY);
      if (stored) {
        inMemoryToken = stored;
        return stored;
      }
    } catch {}
  }
  return '';
}

export interface RequestOptions extends RequestInit {
  skipAuthRefresh?: boolean;
  timeout?: number;
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
}

export async function apiFetch<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  let url = `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;

  // Workaround for Node.js 18+ IPv6 localhost resolution hanging in Next.js SSR
  if (typeof window === 'undefined' && url.includes('localhost')) {
    url = url.replace('localhost', '127.0.0.1');
  }

  const headers = new Headers(options.headers || {});

  const token = getAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeoutMs = options.timeout ?? 10000;
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  let signal: AbortSignal = controller.signal;
  if (options.signal) {
    if (typeof AbortSignal.any === 'function') {
      signal = AbortSignal.any([options.signal, controller.signal]);
    } else {
      options.signal.addEventListener('abort', () => controller.abort(options.signal?.reason), { once: true });
    }
  }

  const isPublicGet = (!options.method || options.method === 'GET') && !token;
  const defaultNext =
    typeof window === 'undefined' && isPublicGet && !options.cache
      ? { revalidate: 60 }
      : undefined;

  const mergedOptions: RequestInit = {
    ...options,
    headers,
    signal,
    credentials: 'include', // Send cookies
    ...((options.next || defaultNext) ? { next: options.next || defaultNext } : {}),
  };

  let response: Response;
  try {
    response = await fetch(url, mergedOptions);
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      if (options.signal?.aborted) {
        throw err;
      }
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  // If unauthorized and we haven't already skipped refresh, deduplicate concurrent token rotations
  if (response.status === 401 && !options.skipAuthRefresh) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      const retryController = new AbortController();
      const retryTimeoutId = setTimeout(() => retryController.abort(), timeoutMs);
      let retrySignal: AbortSignal = retryController.signal;
      if (options.signal) {
        if (typeof AbortSignal.any === 'function') {
          retrySignal = AbortSignal.any([options.signal, retryController.signal]);
        } else {
          options.signal.addEventListener(
            'abort',
            () => retryController.abort(options.signal?.reason),
            { once: true },
          );
        }
      }
      try {
        response = await fetch(url, { ...mergedOptions, headers, signal: retrySignal });
      } finally {
        clearTimeout(retryTimeoutId);
      }
    }
  }

  if (!response.ok) {
    let errorMessage = 'An error occurred.';
    try {
      const errorData = await response.json();
      errorMessage = errorData.message || errorMessage;
      if (Array.isArray(errorMessage)) {
        errorMessage = errorMessage.join(', ');
      }
    } catch {
      // Fallback
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return null as T;
  }

  try {
    return await response.json();
  } catch {
    return null as T;
  }
}
