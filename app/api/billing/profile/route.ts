import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { createServiceClient } from '@/lib/supabase/admin';

const clean = (max: number) => z.string().trim().max(max).transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() || null);
const body = z.object({
  fullName: clean(120).nullable().optional(),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).nullable().optional().or(z.literal('').transform(() => null)),
  companyName: clean(160).nullable().optional(),
  companyAddress: z.string().trim().max(500).transform((s) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim() || null).nullable().optional(),
});

/** GET/PUT /api/billing/profile — the name, country and optional company shown on future invoices. Issued invoices never change. */
export const GET = withUser(
  async (user) => {
    const { data } = await createServiceClient().from('billing_profiles').select('full_name, country, company_name, company_address').eq('user_id', user.id).maybeSingle();
    return ok({ profile: { fullName: data?.full_name ?? '', country: data?.country ?? '', companyName: data?.company_name ?? '', companyAddress: data?.company_address ?? '' } });
  },
  { real: true },
);

export const PUT = withUser(
  async (user, req) => {
    const parsed = body.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, 'invalid_request', 'Check the fields and try again');
    const p = parsed.data;
    const { error } = await createServiceClient().from('billing_profiles').upsert({
      user_id: user.id,
      ...(p.fullName !== undefined ? { full_name: p.fullName } : {}),
      ...(p.country !== undefined ? { country: p.country } : {}),
      ...(p.companyName !== undefined ? { company_name: p.companyName } : {}),
      ...(p.companyAddress !== undefined ? { company_address: p.companyAddress } : {}),
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return ok({ ok: true });
  },
  { real: true },
);
