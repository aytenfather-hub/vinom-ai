import 'server-only';
import { serverSecret } from '@/lib/env';

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Same key within 24h → Resend sends once (webhook retries, double clicks). */
  idempotencyKey?: string;
  tags?: Record<string, string>;
};

export class EmailSendError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const RESEND_URL = 'https://api.resend.com/emails';

/** "VINOM AI <info@vinomai.com>" → "info@vinomai.com" (or the input itself when it is a bare address). */
export const addressOf = (from: string) => (from.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1] ?? from).trim();

/** Where replies go: EMAIL_REPLY_TO when set, otherwise the sender's own address. */
export const replyToAddress = (from: string) => process.env.EMAIL_REPLY_TO?.trim() || addressOf(from);

/**
 * Sends one email through Resend's REST API. Throws NotConfiguredError when RESEND_API_KEY or
 * EMAIL_FROM is missing, EmailSendError when Resend refuses. Never logs the key or the body.
 */
export async function sendEmail(mail: OutgoingEmail, timeoutMs = 4000): Promise<{ id: string }> {
  const key = serverSecret('RESEND_API_KEY', 'resend');
  const from = serverSecret('EMAIL_FROM', 'resend');
  const headers: Record<string, string> = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  if (mail.idempotencyKey) headers['idempotency-key'] = mail.idempotencyKey.slice(0, 256);
  const tags = Object.entries(mail.tags ?? {}).map(([name, value]) => ({ name, value: value.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 256) }));
  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ from, to: [mail.to], reply_to: replyToAddress(from), subject: mail.subject, html: mail.html, text: mail.text, ...(tags.length ? { tags } : {}) }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok || !data.id) throw new EmailSendError(data.name || data.message || `resend_${res.status}`, res.status);
  return { id: data.id };
}
