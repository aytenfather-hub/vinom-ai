/**
 * Starting a generation: which failures are temporary and safe to retry by themselves, without showing an error.
 * Safe means no charge can have been made:
 *  - a 502/503/504 that is not one of our JSON answers (the host, while the app restarts after a deploy): the request
 *    never reached the app;
 *  - our own "provider busy" (provider_unavailable): the server answers it before the charge.
 * Never retried: under maintenance, not enough credits, blocked prompt, limits, or a network error (the request may
 * have reached the server, and a retry could start a second paid job).
 */
export const RETRY_DELAYS_MS = [1500, 4000, 8000];

export function transientStart(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const { status, code } = e as { status?: unknown; code?: unknown };
  if (typeof status !== 'number' || typeof code !== 'string') return false;
  if (code === 'provider_unavailable') return true;
  // `error` is what the browser client sets when the answer was not our JSON (a host page)
  return code === 'error' && (status === 502 || status === 503 || status === 504);
}
