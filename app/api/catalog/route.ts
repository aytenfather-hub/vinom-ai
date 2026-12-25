import { NextResponse } from 'next/server';
import { isRealData } from '@/lib/env';
import { defaultPriceTable } from '@/config/price-table';
import { models } from '@/lib/catalog/models';
import { liveCatalog } from '@/lib/server/gen/catalog';
import { audioPaused, getElevenQuota } from '@/lib/server/gen/quota';
import { featureOn } from '@/lib/server/gen/agents';
import { maintenanceModels } from '@/lib/server/gen/provider-health';
import { paymentTesterFlag, paymentsState } from '@/lib/server/billing/stripe';
import { WELCOME_FLAG, welcomeOn } from '@/lib/server/welcome-flag';
import { getSessionUser } from '@/lib/server/session';
import { BOOST_FLAG, PLAN_SOON_FLAGS, READY_FLAGS, READY_PAGES } from '@/config/availability';

/** Studio feature flags the browser may know about (on/off only). */
export const PUBLIC_FLAGS = [
  'studio.auto_pick', 'studio.compare', 'studio.prompt_builder', 'apps.global_templates', 'film.storyboard', 'studio.busy_note', 'models.pages',
  'brain.brand_kit', 'brain.preferences', 'brain.next_step', 'brain.library', 'fonts.library',
  'studio.songs', 'studio.video_editor', 'studio.brand', 'studio.lipsync', 'ui.motion', 'ui.real_media', 'ui.hero_wall', 'agent.writer',
  'voices.vinom', 'audio.dub_voice_guard', 'audio.dub_example',
  'payments.live',
  'studio.ratio_hint',
  'providers.suggest_alternatives',
  'editor.media_proxy',
  'editor.samples_direct',
  'home.global_gallery',
  'film.ai_script',
  'film.chain_frames', 'film.director_panel', 'film.camera_combo', 'film.script_v2', 'film.cast', 'film.cost_plan',
  ...Object.values(READY_FLAGS),
  ...Object.values(READY_PAGES),
  BOOST_FLAG,
  ...Object.values(PLAN_SOON_FLAGS),
] as const;

/**
 * GET /api/catalog — live model switches + prices, so the studio's cost preview uses exactly the numbers
 * the server will charge (the server still recomputes every price itself). Public: prices are not secret.
 */
export async function GET() {
  if (!isRealData()) {
    return NextResponse.json({
      table: defaultPriceTable,
      models: Object.fromEntries(models.map((m) => [m.slug, { enabled: m.enabled && !m.comingSoon, comingSoon: !!m.comingSoon }])),
    });
  }
  const [live, quota, flagValues, maint] = await Promise.all([liveCatalog(), getElevenQuota(5 * 60_000), Promise.all(PUBLIC_FLAGS.map((k) => featureOn(k))), maintenanceModels().catch(() => new Set<string>())]);
  // ElevenLabs credits used up → its models pause by themselves until the plan renews
  const paused = audioPaused(quota);
  const eleven = new Set(models.filter((m) => m.provider === 'elevenlabs').map((m) => m.slug));
  return NextResponse.json(
    {
      table: live.table,
      models: Object.fromEntries(
        Object.values(live.models).map((m) => {
          const p = paused && eleven.has(m.slug);
          // providers.<id>_paused: a model whose every route is on a paused provider is "under maintenance"
          const mt = !m.comingSoon && m.enabled && maint.has(m.slug);
          return [m.slug, { enabled: m.enabled && !m.comingSoon && !p && !mt, comingSoon: m.comingSoon, ...(p ? { paused: true } : {}), ...(mt ? { maintenance: true } : {}) }];
        }),
      ),
      notices: { audio: { paused, resetAt: paused ? (quota?.resetAt ?? null) : null } },
      flags: { ...Object.fromEntries(PUBLIC_FLAGS.map((k, i) => [k, flagValues[i]])), [WELCOME_FLAG]: await welcomeFor() },
      // checkout state for THIS viewer: open for everyone with the live switch; with the switch off and a Stripe TEST
      // key, open for admins only (the response is private, never a shared/CDN copy)
      payments: publicPayments(await paymentsFor(flagValues[PUBLIC_FLAGS.indexOf('payments.live')] === true)),
    },
    { headers: { 'Cache-Control': 'private, no-cache' } }, // switches must show within seconds; no shared/CDN copy
  );
}

/** The welcome questions for THIS viewer: on for everyone, or on for one named test account. */
async function welcomeFor() {
  if (await featureOn(WELCOME_FLAG).catch(() => false)) return true;
  const user = await getSessionUser().catch(() => null);
  return user ? welcomeOn(user.id) : false;
}

const publicPayments = ({ open, livemode }: { open: boolean; livemode: boolean }) => ({ open, test: open && !livemode });

/** The viewer's role (and tester row) is looked up only when it matters: the switch is off. */
async function paymentsFor(liveSwitch: boolean) {
  const anyone = paymentsState(liveSwitch);
  if (anyone.reason !== 'admin_only') return anyone;
  const user = await getSessionUser().catch(() => null);
  if (!user) return anyone;
  return paymentsState(liveSwitch, { admin: user.role === 'admin', tester: await featureOn(paymentTesterFlag(user.id)) });
}
