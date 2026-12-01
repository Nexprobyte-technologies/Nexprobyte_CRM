import type { CrmBootstrapPayload } from '../types/crm';

let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { error: text };
    }
  }

  if (!res.ok) {
    const err = new Error(
      typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : `Request failed (${res.status})`
    ) as Error & { code?: string; extra?: Record<string, unknown> };
    if (typeof parsed.code === 'string') err.code = parsed.code;
    err.extra = parsed;
    throw err;
  }

  return parsed as T;
}

export function apiGet<T>(url: string): Promise<T> {
  return requestJson<T>(url, { method: 'GET' });
}

export function apiPost<T = { bootstrap: CrmBootstrapPayload }>(url: string, body?: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: 'POST',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiPatch<T = { bootstrap: CrmBootstrapPayload }>(url: string, body?: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: 'PATCH',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiPut<T = { bootstrap: CrmBootstrapPayload }>(url: string, body?: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: 'PUT',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiDelete<T = { bootstrap: CrmBootstrapPayload }>(url: string): Promise<T> {
  return requestJson<T>(url, { method: 'DELETE' });
}
