import { ok, withAdmin } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { listOrders } from '@/lib/server/billing/evidence';
import { demoOrderList } from '@/lib/server/billing/evidence-demo';

/** GET /api/admin/orders?q= — every checkout order (newest first) with its first-use time. Admin + 2FA. */
export const GET = withAdmin(
  async (_admin, req) => {
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80);
    if (!isRealData()) {
      const s = q.toLowerCase();
      return ok({ orders: demoOrderList().filter((o) => !s || o.id.includes(s) || (o.email ?? '').includes(s)) });
    }
    return ok({ orders: await listOrders(q) });
  },
  { real: true },
);
