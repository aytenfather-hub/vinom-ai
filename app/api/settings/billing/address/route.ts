import { latency, ok, readJson, withUser } from '@/lib/server/http';
import { extrasFor, invalid, summaryFor } from '@/lib/server/settings';
import { billingAddressSchema } from '@/components/settings/schemas';

/** PUT — billing address (company name and address, printed on invoices). */
export const PUT = withUser(async (user, req) => {
  await latency();
  const parsed = billingAddressSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  extrasFor(user.id).billing = parsed.data;
  return ok({ settings: summaryFor(user) });
});
