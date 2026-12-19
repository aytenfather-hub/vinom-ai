'use client';
import { localizeServerMessage } from './server-messages';

export class ApiClientError extends Error {
  constructor(public status: number, public code: string, message: string, public data?: Record<string, unknown>) {
    super(message);
  }
}

export const comingSoonText = () =>
  typeof document !== 'undefined' && document.documentElement.lang === 'ar'
    ? 'قريباً ✦ هذه الميزة قيد التجهيز وستكون متاحة قريباً.'
    : 'Coming soon ✦ this feature is on its way.';

/** Typed fetch for our /api routes. Throws ApiClientError on non-2xx. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: init.body ? { 'content-type': 'application/json' } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const json = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) {
    const err = json?.error ?? {};
    const code = err.code ?? 'error';
    // a feature that is not live yet: one friendly line in the page's language, wherever it is shown
    const message = code === 'coming_soon' ? comingSoonText() : localizeServerMessage(err.message ?? res.statusText);
    throw new ApiClientError(res.status, code, message, err);
  }
  return json as T;
}

export const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, String(v === true ? 1 : v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
