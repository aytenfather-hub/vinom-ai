import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { TERMS_VERSION, termsUrlFor as companyTermsUrlFor } from '@/config/company';
import enAuth from '@/messages/en/auth.json';
import arAuth from '@/messages/ar/auth.json';
import { internalUserIds } from '@/lib/server/billing/internal';

/**
 * Dispute evidence (chargebacks): Terms acceptance at sign-up, the exact checkout consent of each order, and the
 * first use of each order's credits. Every table written here is append-only and kept 6 years (see
 * supabase/migrations/20261221090000_order_evidence.sql). IP and user agent always come from the request headers on
 * the server (the same header the rate limits use), never from anything the client puts in a body.
 */

type Locale = 'en' | 'ar';
export type RequestMeta = { ip: string | null; userAgent: string | null };

/** The Terms version in force now (the version the legal pages show; stored as terms_version). */
export const CURRENT_TERMS_VERSION = TERMS_VERSION;

/** Permanent link to one exact version of the Terms (https://vinomai.com/<locale>/legal/terms/v/<version>). */
export const termsUrlFor = (version: string, locale: Locale) => companyTermsUrlFor(version, locale);

/** Client IP (first X-Forwarded-For hop, as lib/server/rate-limit clientIp) and user agent, trimmed to the column sizes. */
export function metaFromHeaders(h: Headers): RequestMeta {
  const ip = (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? '').trim().slice(0, 64);
  const ua = (h.get('user-agent') ?? '').trim().slice(0, 512);
  return { ip: ip || null, userAgent: ua || null };
}

/** The request headers of the current route handler (server only). */
export async function requestMeta(): Promise<RequestMeta> {
  const { headers } = await import('next/headers');
  return metaFromHeaders(await headers());
}

const stripTags = (s: string) => s.replace(/<\/?[a-z]+>/g, '');

/** The words shown next to the sign-up box (email) or under the Google/Apple buttons, as plain text. */
export function signupConsentText(source: 'signup_email' | 'signup_oauth', locale: Locale): string {
  const m = locale === 'ar' ? arAuth : enAuth;
  return stripTags(source === 'signup_email' ? m.signup.terms : m.signup.byContinuing);
}

/**
 * Records that this user accepted the Terms and the Privacy Policy now. Idempotent per (user, source, version).
 * Never throws: the account already exists when this runs, so a failed write is logged (and alerted) instead.
 */
export async function recordLegalConsent(a: { userId: string; source: 'signup_email' | 'signup_oauth'; locale: Locale; meta: RequestMeta; at?: string }): Promise<boolean> {
  try {
    const { error } = await createServiceClient()
      .from('legal_consents')
      .upsert(
        {
          user_id: a.userId,
          source: a.source,
          terms_version: CURRENT_TERMS_VERSION,
          privacy_version: CURRENT_TERMS_VERSION,
          consent_text: signupConsentText(a.source, a.locale),
          locale: a.locale,
          ip: a.meta.ip,
          user_agent: a.meta.userAgent,
          ...(a.at ? { accepted_at: a.at } : {}),
        },
        { onConflict: 'user_id,source,terms_version', ignoreDuplicates: true },
      );
    if (error) throw error;
    return true;
  } catch (e) {
    console.error('[evidence] legal consent not recorded', a.userId, (e as Error)?.message?.slice(0, 160));
    return false;
  }
}

/**
 * After a generation's credits are captured: attribute the spend (FIFO) to any paid order whose credits it is the
 * first to use. Best-effort and silent: it can never fail, slow down or block a generation.
 */
export async function noteFirstUse(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    const { error } = await createServiceClient().rpc('record_order_first_use', { p_user: userId });
    if (error) console.warn('[evidence] first use not recorded', error.message?.slice(0, 160));
  } catch (e) {
    console.warn('[evidence] first use not recorded', (e as Error)?.message?.slice(0, 160));
  }
}

// ------------------------------------------------------------------------------------------ admin: one order's evidence

export type OrderEvidence = {
  order: {
    id: string; userId: string; kind: string; planId: string | null; interval: string | null; packId: string | null; credits: number;
    amountMinor: number; currency: string; status: string; livemode: boolean; createdAt: string; paidAt: string | null;
    stripeSessionId: string | null; paymentRef: string | null; receiptUrl: string | null; termsVersion: string; termsUrl: string;
  };
  user: { id: string; email: string | null; name: string | null; createdAt: string | null; deleted: boolean };
  consent: {
    at: string; checked: boolean; text: string; textVersion: string; locale: string; termsVersion: string; ip: string | null; userAgent: string | null;
    /** true when only the order row's own copy exists (orders placed before the evidence table) */
    legacy?: boolean;
  } | null;
  signup: { source: string; at: string; termsVersion: string; privacyVersion: string; text: string; locale: string; ip: string | null; userAgent: string | null }[];
  documents: { id: string; kind: string; number: string; issuedAt: string; totalMinor: number; currency: string; receiptUrl: string | null }[];
  firstUse: { at: string; capturedAt: string | null; generationId: string; tool: string | null; model: string | null; credits: number | null; recordedAt: string } | null;
  refunds: { number: string; issuedAt: string; totalMinor: number }[];
};

export type OrderListRow = { id: string; userId: string; email: string | null; kind: string; product: string; amountMinor: number; currency: string; status: string; livemode: boolean; createdAt: string; firstUsedAt: string | null };

export function productLabel(o: { kind: string; plan_id?: string | null; planId?: string | null; interval?: string | null; pack_id?: string | null; packId?: string | null; credits: number }): string {
  const plan = o.plan_id ?? o.planId;
  const pack = o.pack_id ?? o.packId;
  if (o.kind === 'subscription') return `${plan ?? '?'} · ${o.interval === 'year' ? 'yearly' : 'monthly'}`;
  return `${pack ?? 'pack'} · ${o.credits.toLocaleString('en')} credits`;
}

export async function listOrders(q: string): Promise<OrderListRow[]> {
  const sb = createServiceClient();
  let query = sb.from('billing_orders').select('id, user_id, kind, plan_id, interval, pack_id, credits, amount_minor, currency, status, livemode, created_at').order('created_at', { ascending: false }).limit(200);
  const s = q.trim();
  if (/^[0-9a-f-]{36}$/i.test(s)) query = query.or(`id.eq.${s},user_id.eq.${s}`);
  else if (s) query = query.or(`stripe_session_id.eq.${s.replace(/[^A-Za-z0-9_]/g, '')},payment_ref.eq.${s.replace(/[^A-Za-z0-9_]/g, '')}`);
  const [{ data, error }, internal] = await Promise.all([query, s ? Promise.resolve(new Set<string>()) : internalUserIds()]);
  if (error) throw error;
  // the internal (owner) account is not a sale: left out of the list, still found by an explicit search
  const rows = (data ?? []).filter((r) => !internal.has(r.user_id));
  const ids = rows.map((r) => r.id);
  const users = [...new Set(rows.map((r) => r.user_id))];
  const [uses, emails] = await Promise.all([
    ids.length ? sb.from('order_first_use').select('order_id, first_used_at').in('order_id', ids) : Promise.resolve({ data: [] as { order_id: string; first_used_at: string }[] }),
    Promise.all(users.map(async (u) => [u, (await sb.auth.admin.getUserById(u)).data.user?.email ?? null] as const)),
  ]);
  const used = new Map((uses.data ?? []).map((u) => [u.order_id, u.first_used_at]));
  const mail = new Map(emails);
  return rows.map((r) => ({
    id: r.id, userId: r.user_id, email: mail.get(r.user_id) ?? null, kind: r.kind, product: productLabel(r), amountMinor: r.amount_minor, currency: r.currency,
    status: r.status, livemode: r.livemode, createdAt: r.created_at, firstUsedAt: used.get(r.id) ?? null,
  }));
}

/** Parses the legacy "version | locale | text" copy stored on billing_orders.consent_text. */
export function parseOrderConsentText(s: string): { textVersion: string; locale: string; text: string } {
  const m = /^([^|]+) \| (en|ar) \| ([\s\S]*)$/.exec(s);
  return m ? { textVersion: m[1].trim(), locale: m[2], text: m[3] } : { textVersion: '', locale: '', text: s };
}

export async function loadOrderEvidence(orderId: string): Promise<OrderEvidence | null> {
  const sb = createServiceClient();
  const { data: o, error } = await sb.from('billing_orders').select('*').eq('id', orderId).maybeSingle();
  if (error) throw error;
  if (!o) return null;
  // first use may not be recorded yet if the hook was skipped: try once more (idempotent, cheap)
  await noteFirstUse(o.user_id);
  const [consent, signups, docs, use, auth, prof] = await Promise.all([
    sb.from('order_consents').select('*').eq('order_id', o.id).maybeSingle(),
    sb.from('legal_consents').select('*').eq('user_id', o.user_id).order('accepted_at'),
    sb.from('billing_documents').select('id, kind, number, issued_at, total_minor, currency, original_id, snapshot').eq('order_id', o.id).order('issued_at'),
    sb.from('order_first_use').select('*').eq('order_id', o.id).maybeSingle(),
    sb.auth.admin.getUserById(o.user_id),
    sb.from('profiles').select('display_name').eq('user_id', o.user_id).maybeSingle(),
  ]);
  const c = consent.data;
  const legacy = parseOrderConsentText(o.consent_text);
  const u = auth.data.user;
  const docRows = docs.data ?? [];
  const locale = (c?.locale === 'ar' || legacy.locale === 'ar' ? 'ar' : 'en') as Locale;
  return {
    order: {
      id: o.id, userId: o.user_id, kind: o.kind, planId: o.plan_id, interval: o.interval, packId: o.pack_id, credits: o.credits,
      amountMinor: o.amount_minor, currency: o.currency, status: o.status, livemode: o.livemode, createdAt: o.created_at, paidAt: o.paid_at,
      stripeSessionId: o.stripe_session_id, paymentRef: o.payment_ref ?? null, receiptUrl: o.receipt_url ?? null,
      termsVersion: o.terms_version, termsUrl: termsUrlFor(o.terms_version, locale),
    },
    user: { id: o.user_id, email: u?.email ?? null, name: prof.data?.display_name ?? null, createdAt: u?.created_at ?? null, deleted: !u },
    consent: c
      ? { at: c.consented_at, checked: c.consent_checked, text: c.consent_text, textVersion: c.consent_text_version, locale: c.locale, termsVersion: c.terms_version, ip: c.ip, userAgent: c.user_agent }
      : { at: o.consent_at, checked: o.immediate_access_consent, text: legacy.text, textVersion: legacy.textVersion, locale: legacy.locale, termsVersion: o.terms_version, ip: null, userAgent: null, legacy: true },
    signup: (signups.data ?? []).map((s) => ({ source: s.source, at: s.accepted_at, termsVersion: s.terms_version, privacyVersion: s.privacy_version, text: s.consent_text, locale: s.locale, ip: s.ip, userAgent: s.user_agent })),
    documents: docRows.map((d) => ({ id: d.id, kind: d.kind, number: d.number, issuedAt: d.issued_at, totalMinor: d.total_minor, currency: d.currency, receiptUrl: ((d.snapshot as { receiptUrl?: string } | null)?.receiptUrl) ?? null })),
    firstUse: use.data
      ? { at: use.data.first_used_at, capturedAt: use.data.captured_at, generationId: use.data.generation_id, tool: use.data.tool, model: use.data.model_slug, credits: use.data.credits_spent, recordedAt: use.data.recorded_at }
      : null,
    refunds: docRows.filter((d) => d.kind === 'credit_note').map((d) => ({ number: d.number, issuedAt: d.issued_at, totalMinor: d.total_minor })),
  };
}
