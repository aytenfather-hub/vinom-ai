import { z } from 'zod';
import { fail, findClientPriceKey, ok, readJson, withUser } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { createCheckout } from '@/lib/server/billing/service';
import { describeStripeError, StripeError } from '@/lib/server/billing/stripe';
import { metaFromHeaders } from '@/lib/server/billing/evidence';

const body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('credits'), packId: z.string().max(40), consent: z.literal(true), locale: z.enum(['en', 'ar']) }),
  z.object({ kind: z.literal('subscription'), planId: z.string().max(20), interval: z.enum(['month', 'year']), consent: z.literal(true), renewalConsent: z.literal(true), locale: z.enum(['en', 'ar']) }),
]);

/**
 * POST /api/billing/checkout — opens Stripe Checkout. The price comes from the server; the request names a
 * product only. `consent: true` (the unticked immediate-access box) is required and stored with the order.
 */
export const POST = withUser(
  async (user, req) => {
    const raw = await readJson(req);
    if (findClientPriceKey(raw)) return fail(400, 'price_not_allowed', 'Prices are set by the server');
    const parsed = body.safeParse(raw);
    if (!parsed.success) {
      const consentMissing = parsed.error.issues.some((i) => i.path[0] === 'consent' || i.path[0] === 'renewalConsent');
      return fail(400, consentMissing ? 'consent_required' : 'invalid_request', consentMissing ? 'Please tick the box to continue' : 'Invalid request');
    }
    if (!(await rateLimit('checkout:user', user.id))) return fail(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.');
    try {
      // dispute evidence: IP + user agent from the request headers (never from the body)
      const r = await createCheckout({ id: user.id, email: user.email, role: user.role }, parsed.data, metaFromHeaders(req.headers));
      return r.ok ? ok({ url: r.url, orderId: r.orderId }) : fail(r.status, r.code, r.message);
    } catch (e) {
      if (e instanceof StripeError) {
        console.error(`[checkout] stripe ${describeStripeError(e)} kind=${parsed.data.kind}${parsed.data.kind === 'subscription' ? `/${parsed.data.planId}/${parsed.data.interval}` : `/${parsed.data.packId}`}`);
        return fail(502, 'payment_provider', 'The payment page could not be opened. Please try again.');
      }
      throw e;
    }
  },
  { real: true },
);
