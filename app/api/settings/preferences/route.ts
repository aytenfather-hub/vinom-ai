import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { getPlan } from '@/config/plans';
import { getModel } from '@/lib/catalog/models';
import { extrasFor, invalid, summaryFor } from '@/lib/server/settings';
import { preferencesPatchSchema } from '@/components/settings/schemas';
import { isRealData } from '@/lib/env';
import { getRealAuth, toPreferences } from '@/lib/server/auth/real';
import { realSettingsSummary } from '@/lib/server/auth/settings-real';
import { updateRealPreferences } from '@/lib/server/auth/settings-write';

/** PATCH /api/settings/preferences — partial update of preferences (+ settings-only extras). */
export const PATCH = withUser(async (user, req) => {
  await latency();
  const parsed = preferencesPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  if (isRealData()) {
    const r = await updateRealPreferences(user.id, parsed.data);
    if (!r.ok) return fail(r.status, r.code, r.message);
    return ok({ preferences: toPreferences(r.row), settings: await realSummary(r.row) });
  }
  const db = getDb();
  const prefs = db.preferences.get(user.id);
  if (!prefs) return fail(404, 'not_found');
  const x = extrasFor(user.id);
  const d = parsed.data;
  if (d.locale) prefs.locale = d.locale;
  if (d.theme) prefs.theme = d.theme;
  if (d.reduceMotion !== undefined) prefs.reduceMotion = d.reduceMotion;
  if (d.timeZone) prefs.timeZone = d.timeZone;
  if (d.currency) prefs.currency = d.currency;
  if (d.region) x.region = d.region;
  if (d.dateFormat) x.dateFormat = d.dateFormat;
  if (d.numberFormat) x.numberFormat = d.numberFormat;
  if (d.lowCreditThreshold !== undefined) prefs.lowCreditThreshold = d.lowCreditThreshold;
  if (d.experience) prefs.experience = d.experience;
  if (d.lowCreditAlert !== undefined) x.lowCreditAlert = d.lowCreditAlert;
  if (d.notifications) prefs.notifications = { ...prefs.notifications, ...d.notifications };
  if (d.defaults) {
    const { imageResolution, resultsCount, ...rest } = d.defaults;
    const img = getModel(rest.imageModel), vid = getModel(rest.videoModel);
    if (!img || img.kind !== 'image' || !vid || vid.kind !== 'video') return fail(400, 'invalid', 'model');
    const plan = getPlan(db.subscriptions.get(user.id)!.planId);
    // Free plan always carries the watermark (plan-gated) — the server decides, not the client.
    const watermark = plan.watermark ? true : rest.watermark;
    if (plan.maxResolution !== '4K' && (rest.resolution === '4K' || imageResolution === '4K')) return fail(403, 'resolution_locked', 'resolutionLocked');
    prefs.defaults = { ...prefs.defaults, ...rest, watermark };
    x.imageResolution = imageResolution;
    x.resultsCount = resultsCount;
  }
  return ok({ preferences: prefs, settings: summaryFor(user) });
}, { real: true });
/** The settings summary for a real account after a write (Supabase Auth user + the updated profile row). */
async function realSummary(row: Parameters<typeof realSettingsSummary>[1]) {
  const a = await getRealAuth();
  return a ? realSettingsSummary(a.user, row) : null;
}
