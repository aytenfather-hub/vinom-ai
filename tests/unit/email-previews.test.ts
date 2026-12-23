import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adminAlertContent, authEmailContent, renderLayout, type AuthEmailKind } from '@/lib/server/email/templates';
import { creditNoteEmail, creditsExhaustedEmail, lowCreditsEmail, receiptEmail, renewalReminderEmail, trialCreditsEndingEmail, trialCreditsExpiredEmail, trialCreditsOutEmail, trialEndingEmail, welcomeEmail } from '@/lib/server/email/billing-templates';

/**
 * One sample of every email we send, Arabic and English, rendered through the real layout. Nothing is sent.
 * WRITE_EMAIL_PREVIEWS=1 npx vitest run tests/unit/email-previews.test.ts writes them to docs/email-previews/.
 */
const SITE = 'https://vinomai.com';
const name = 'Layla';
const AUTH: AuthEmailKind[] = ['signup', 'magiclink', 'recovery', 'email_change_new', 'reauthentication', 'password_changed_notification'];
const samples = (l: 'ar' | 'en') => ({
  welcome: welcomeEmail(l, { name, appUrl: `${SITE}/${l}/app` }),
  receipt: receiptEmail(l, {
    name, kind: 'subscription', description: { en: 'Creator plan — monthly', ar: 'خطة Creator — شهري' }, amountText: '$19.00', recordNumber: 'VIN-2026-000123',
    paidAt: '2026-12-22T10:00:00Z', recordUrl: `${SITE}/${l}/app/settings/billing`, stripeReceiptUrl: 'https://pay.stripe.com/receipts/sample',
    immediateAccessConsent: { at: '2026-12-22T09:59:30Z' }, terms: { version: '2026-12-20', url: `${SITE}/${l}/legal/terms/v/2026-12-20` },
  }),
  renewal_reminder: renewalReminderEmail(l, { name, planName: 'Creator', amountText: '$190.00', renewsOn: '2027-01-05T00:00:00Z', interval: 'yearly', manageUrl: `${SITE}/${l}/app/settings/billing` }),
  trial_ending: trialEndingEmail(l, { name, planName: 'Creator', amountText: '$19.00', chargesOn: '2026-12-25T00:00:00Z', manageUrl: `${SITE}/${l}/app/settings/billing` }),
  low_credits: lowCreditsEmail(l, { name, balance: 12, topUpUrl: `${SITE}/${l}/pricing` }),
  credits_out: creditsExhaustedEmail(l, { name, topUpUrl: `${SITE}/${l}/pricing` }),
  trial_credits_ending: trialCreditsEndingEmail(l, { name, balance: 32, expiresOn: '2027-01-22T21:00:00Z', fromPrice: '$9', startUrl: `${SITE}/${l}/app`, plansUrl: `${SITE}/${l}/pricing` }),
  trial_credits_expired: trialCreditsExpiredEmail(l, { name, expired: 18, made: 6, days: 30, fromPrice: '$9', plansUrl: `${SITE}/${l}/pricing`, libraryUrl: `${SITE}/${l}/app/library` }),
  trial_credits_out: trialCreditsOutEmail(l, { name, fromPrice: '$9', plansUrl: `${SITE}/${l}/pricing` }),
  credit_note: creditNoteEmail(l, { name, creditNoteNumber: 'CN-2026-000007', invoiceNumber: 'VIN-2026-000123', amountText: '$19.00', url: `${SITE}/${l}/app/settings/billing` }),
  admin_alert: adminAlertContent(l, [{ kind: 'safety_check_unavailable', severity: 'warning', title: 'The image safety check could not run', created_at: '2026-12-22T08:00:00Z' }], `${SITE}/${l}/admin`),
  ...Object.fromEntries(AUTH.map((k) => [`auth_${k}`, authEmailContent(k, l, { name, email: 'layla@example.com', newEmail: 'new@example.com', url: `${SITE}/api/auth/callback?sample=1`, code: '123456' })])),
});

describe('email samples (rendered, never sent)', () => {
  for (const l of ['ar', 'en'] as const) {
    it(`every email renders in ${l}`, () => {
      const out: string[] = [];
      for (const [k, c] of Object.entries(samples(l))) {
        const r = renderLayout(l, SITE, c);
        expect(r.subject.length, k).toBeGreaterThan(3);
        expect(r.html, k).toContain(l === 'ar' ? 'dir="rtl"' : 'dir="ltr"');
        expect(r.text.length, k).toBeGreaterThan(20);
        if (process.env.WRITE_EMAIL_PREVIEWS) {
          mkdirSync('docs/email-previews', { recursive: true });
          writeFileSync(`docs/email-previews/${l}-${k}.html`, r.html);
          out.push(`| ${k} | ${r.subject.replace(/\|/g, '/')} |`);
        }
      }
      if (process.env.WRITE_EMAIL_PREVIEWS) writeFileSync(`docs/email-previews/${l}-index.md`, `| type | subject |\n|---|---|\n${out.join('\n')}\n`);
    });
  }
});
