const API_URL =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_URL ?? 'http://localhost:3100/api';

export function getToken() {
  return localStorage.getItem('ao_token');
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem('ao_token', token);
  else localStorage.removeItem('ao_token');
}

export function logout() {
  setToken(null);
}

export async function api<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail =
        body.message?.toString?.() ??
        (Array.isArray(body.message) ? body.message.join(', ') : undefined) ??
        body.error ??
        JSON.stringify(body);
    } catch {
      detail = await res.text();
    }
    throw new Error(detail || `HTTP ${res.status}`);
  }
  const ct = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) return res.json();
  return (await res.text()) as T;
}

export function apiBase() {
  return API_URL.replace(/\/api$/, '');
}
