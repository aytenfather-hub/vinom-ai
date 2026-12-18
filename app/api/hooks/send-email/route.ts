import { NextResponse } from 'next/server';
import { isRealData, NotConfiguredError, siteUrl } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { verifyWebhook, WebhookVerifyError } from '@/lib/server/email/webhook';
import { planAuthEmails, sendEmailPayload } from '@/lib/server/email/auth-hook';
import { sendEmail } from '@/lib/server/email/resend';

/** Supabase reads `{ error: { http_code, message } }` from a failed hook and shows the message to the client. */
const hookError = (status: number, message: string) => NextResponse.json({ error: { http_code: status, message } }, { status });

const MAX_BODY = 64 * 1024;

async function profileLocale(userId: string): Promise<string | null> {
  try {
    const db = createServiceClient();
    const query = db.from('profiles').select('locale').eq('user_id', userId).maybeSingle();
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
    const res = await Promise.race([query, timeout]);
    return res && 'data' in res ? (res.data?.locale ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Supabase Auth "Send Email" hook (HTTP). Replaces Supabase's own mailer: every auth email
 * (confirm signup, reset password, change email, security notices) is rendered here in the
 * user's language with the VINOM brand and sent through Resend.
 * Only Supabase can call it: the body is checked against SEND_EMAIL_HOOK_SECRET (Standard Webhooks).
 */
export async function POST(req: Request) {
  if (!isRealData()) return hookError(404, 'Not found');
  const secret = process.env.SEND_EMAIL_HOOK_SECRET?.trim();
  if (!secret) return hookError(503, 'Email hook is not configured');

  const body = await req.text();
  if (body.length > MAX_BODY) return hookError(413, 'Payload too large');
  let webhookId: string;
  try {
    ({ id: webhookId } = verifyWebhook(secret, req.headers, body));
  } catch (e) {
    if (e instanceof WebhookVerifyError) return hookError(401, 'Invalid signature');
    throw e;
  }

  let payload;
  try {
    payload = sendEmailPayload.parse(JSON.parse(body));
  } catch {
    return hookError(400, 'Invalid payload');
  }

  const kind = payload.email_data.email_action_type;
  const emails = planAuthEmails(payload, siteUrl(), await profileLocale(payload.user.id));
  try {
    await Promise.all(
      emails.map((m) =>
        sendEmail({
          to: m.to,
          subject: m.subject,
          html: m.html,
          text: m.text,
          idempotencyKey: `auth:${webhookId}:${m.kind}`,
          tags: { category: 'auth', kind: m.kind, locale: m.locale },
        }),
      ),
    );
  } catch (e) {
    if (e instanceof NotConfiguredError) return hookError(503, 'Email sending is not configured');
    console.error('[hooks/send-email] send failed', kind, payload.user.id, e instanceof Error ? e.message : e);
    return hookError(502, 'Could not send the email, try again in a minute');
  }
  return NextResponse.json({});
}
