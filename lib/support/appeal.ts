/**
 * "Ask for a human review" (Terms 12.2 / 14.4, AUP 5.5): every block or removal notice links to the contact form
 * with the `appeal` topic preselected. The form stores it as a high-priority support ticket (/admin/support).
 * Shared by server (notification links) and client (toasts, result cards). Locale prefix is added by <Link>.
 */
export type AppealKind = 'prompt' | 'upload' | 'result' | 'removed' | 'warning' | 'account';

export function appealHref(kind: AppealKind, ref?: string | null): string {
  const p = new URLSearchParams({ topic: 'appeal', kind });
  if (ref) p.set('ref', ref.slice(0, 80));
  return `/contact?${p.toString()}`;
}
