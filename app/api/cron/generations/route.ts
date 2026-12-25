import { ok } from '@/lib/server/http';
import { cronGuard } from '@/lib/server/cron';
import { sweepActive } from '@/lib/server/gen/engine';
import { backfillPosters } from '@/lib/server/gen/poster';
import { refreshElevenQuota } from '@/lib/server/gen/quota';
import { advanceActiveAds } from '@/lib/server/ads/product-ad';

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` — every few minutes: polls generations whose webhook
 * is late and refunds the ones past their deadline (image 3 min, video 15 min, audio 2 min).
 * Users' own pages also poll their active jobs, so this is the safety net, not the main path.
 * Also reads the ElevenLabs credit balance (free call) for the admin counter and the 80% / used-up alerts.
 */
export async function POST(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  const [checked, quota] = await Promise.all([sweepActive(50), refreshElevenQuota()]);
  // product ads: start their next shots and the final join (each step is its own priced generation)
  const ads = await advanceActiveAds(20).catch((e) => { console.error('[cron] ads', (e as Error).message); return -1; });
  // older videos without a cover image: a few per run (never blocks the sweep)
  const posters = await backfillPosters(3).catch((e) => { console.error('[cron] posters', (e as Error).message); return -1; });
  return ok({ checked, ads, posters, elevenlabs: quota ? { pct: quota.pct, remaining: quota.remaining, error: quota.error ?? null } : null });
}
