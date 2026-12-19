import 'server-only';
import { pathPrefix } from '@/i18n/routing';
import { createHash } from 'node:crypto';
import { integrations, NotConfiguredError, siteUrl } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { sendEmail } from './resend';
import { adminAlertContent, renderLayout, type EmailLocale } from './templates';

/**
 * Emails every active admin the open warning/critical alerts that were not emailed yet, as one
 * digest per admin in their language. Each alert is claimed (emailed_at set) before sending, so two
 * runs at once never email it twice; if no email could be sent the claim is released for the next run.
 */
export async function emailAdminAlerts(limit = 20) {
  if (!integrations().resend) throw new NotConfiguredError('resend');
  const db = createServiceClient();

  const { data: pending, error } = await db
    .from('admin_alerts')
    .select('id')
    .is('emailed_at', null)
    .is('resolved_at', null)
    .in('severity', ['warning', 'critical'])
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  if (!pending?.length) return { alerts: 0, sent: 0 };

  const { data: claimed, error: claimError } = await db
    .from('admin_alerts')
    .update({ emailed_at: new Date().toISOString() })
    .in('id', pending.map((a) => a.id))
    .is('emailed_at', null)
    .select('id, kind, severity, title, created_at');
  if (claimError) throw claimError;
  if (!claimed?.length) return { alerts: 0, sent: 0 };
  const release = () => db.from('admin_alerts').update({ emailed_at: null }).in('id', claimed.map((a) => a.id));

  const { data: admins, error: adminError } = await db.from('profiles').select('user_id, locale').eq('role', 'admin').eq('status', 'active');
  if (adminError) {
    await release();
    throw adminError;
  }

  const alerts = claimed.sort((a, b) => (a.severity === b.severity ? a.created_at.localeCompare(b.created_at) : a.severity === 'critical' ? -1 : 1));
  let sent = 0;
  for (const admin of admins ?? []) {
    try {
      const { data } = await db.auth.admin.getUserById(admin.user_id);
      const to = data.user?.email;
      if (!to) continue;
      const locale: EmailLocale = admin.locale === 'ar' ? 'ar' : 'en';
      const mail = renderLayout(locale, siteUrl(), adminAlertContent(locale, alerts, `${siteUrl()}${pathPrefix(locale)}/admin`));
      await sendEmail({
        to,
        ...mail,
        idempotencyKey: `alerts:${admin.user_id}:${createHash('sha256').update(alerts.map((a) => a.id).join(',')).digest('hex')}`,
        tags: { category: 'admin_alert' },
      });
      sent++;
    } catch (e) {
      console.error('[admin-alerts] email failed for admin', admin.user_id, e instanceof Error ? e.message : e);
    }
  }
  if (!sent) await release();
  return { alerts: alerts.length, sent };
}
