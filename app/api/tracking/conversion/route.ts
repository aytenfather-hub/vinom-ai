import { fail, ok, withUser } from '@/lib/server/http';
import { createServiceClient } from '@/lib/supabase/admin';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/tracking/conversion?order=<id> — read only. The signed-in buyer's own order, once the payment webhook
 * marked it paid: the real amount and currency for the "Purchase" ad conversion (never a price the page guessed).
 */
export const GET = withUser(
  async (user, req) => {
    const id = new URL(req.url).searchParams.get('order') ?? '';
    if (!UUID.test(id)) return fail(400, 'bad_request', 'order id needed');
    const { data, error } = await createServiceClient()
      .from('billing_orders')
      .select('id, status, amount_minor, currency, livemode, kind')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return fail(404, 'not_found', 'No such order');
    const paid = data.status === 'paid' && data.livemode === true; // test-mode payments are never reported to ad networks
    return ok(paid ? { paid, value: Number(data.amount_minor) / 100, currency: String(data.currency).toUpperCase(), kind: data.kind } : { paid: false });
  },
  { real: true },
);
