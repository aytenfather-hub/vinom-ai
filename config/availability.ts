import { isRealData } from '@/lib/env';

/**
 * Parts of the app that are not live on real data yet. They stay in the menus, in the same place, with a clear
 * «قريباً / Soon» tag, and their pages show the coming-soon bar. Remove an entry the day it goes live.
 * Demo mode (preview, tests) shows everything as before.
 */
/** Marketing: URL → ad, the ad editor and generations are real; projects and ad-reference are not yet. */
export const SOON_SECTIONS = ['/app/film', '/app/marketing/projects', '/app/marketing/ad-reference'] as const;
/** Edit tools that run on a real provider today (the rest are tagged «soon» in the switcher). */
export const LIVE_EDIT_TOOLS = new Set(['upscale-image', 'remove-bg', 'inpaint', 'outpaint', 'upscale-video', 'relight']);

export const sectionSoon = (href: string) => isRealData() && SOON_SECTIONS.some((s) => href === s || href.startsWith(`${s}/`));
export const editToolSoon = (slug: string) => isRealData() && !LIVE_EDIT_TOOLS.has(slug);

/**
 * Studios not finished for customers yet: on real sites only admins see and open them (menus, tool lists, pages).
 * Customers get no link and a 404 on the page. Remove an entry the day the studio is ready.
 */
export const STAFF_ONLY_SECTIONS = ['/app/marketing', '/app/film'] as const;
const pathOf = (href: string) => href.split('?')[0];
export const staffOnlySection = (href: string) => isRealData() && STAFF_ONLY_SECTIONS.some((s) => pathOf(href) === s || pathOf(href).startsWith(`${s}/`));
/** Hidden from this viewer? (admins see staff-only studios) */
export const hiddenSection = (href: string, isAdmin: boolean) => !isAdmin && staffOnlySection(href);

/**
 * Things a customer would see that do not run for real yet. On the real site each one is hidden everywhere (tool card,
 * link, menu entry, studio option, its page, llms.txt) until its flag is turned on in admin → Flags. Nothing is deleted:
 * turn the flag on once the feature runs for real, and it comes back. Demo mode (preview, tests) shows everything.
 */
export const READY_FLAGS = {
  /** Edit Video: extend, replace, background, voice, fps, resolution (lip sync is live on its own, studio.lipsync) */
  'edit-video': 'ready.video_edit',
  stabilize: 'ready.edit_stabilize',
  color: 'ready.edit_color',
  reframe: 'ready.edit_reframe',
  compress: 'ready.edit_compress',
} as const;
export type ReadyKey = keyof typeof READY_FLAGS;
/** The on/off of flags by key (undefined while the catalog loads: hidden). */
export type FlagValues = Partial<Record<string, boolean>>;
/** Hidden from customers right now? */
export const notReady = (slug: string, flags: FlagValues | undefined) => {
  const key = (READY_FLAGS as Record<string, string>)[slug];
  return !!key && isRealData() && flags?.[key] !== true;
};

/**
 * Public pages that describe something customers cannot use yet: on the real site each is hidden (404, no link, not
 * in the sitemap or llms.txt) until its flag is on. Turn a flag on once the thing it describes works.
 */
export const READY_PAGES = {
  /** the public API: no /v1 endpoints and no customer API keys yet */
  '/developers': 'ready.developers',
  '/help/api-keys': 'ready.developers',
  /** referral rewards: nothing reads ?ref= or gives the credits yet */
  '/referral': 'ready.referral',
} as const;
/** The creator programme's online form (the API answers «coming soon»); until then people apply by email. */
export const CREATORS_APPLY_FLAG = 'ready.creators_apply';
export const pageNotReady = (path: string, flags: FlagValues | undefined) => {
  const key = (READY_PAGES as Record<string, string>)[path];
  return !!key && isRealData() && flags?.[key] !== true;
};
/**
 * «Priority queue (Boost)» on paid plans: real providers (Replicate, fal) have no priority lane and VINOM sends every job
 * straight to them, so a boosted job is not faster today. The plan line stays hidden until a real lane exists.
 */
export const BOOST_FLAG = 'ready.boost';
export const boostNotReady = (flags: FlagValues | undefined) => isRealData() && flags?.[BOOST_FLAG] !== true;
/**
 * Plan lines for things not built yet: team seats (with shared credits) on Business, and priority support. The line
 * stays on the plans but shows 🔒 «coming soon» instead of a tick or a number until its flag is on.
 */
export const PLAN_SOON_FLAGS = {
  teamSeats: 'ready.team_seats',
  prioritySupport: 'ready.priority_support',
} as const;
export type PlanSoonRow = keyof typeof PLAN_SOON_FLAGS;
export const planLineSoon = (row: string, flags: FlagValues | undefined) => {
  const key = (PLAN_SOON_FLAGS as Record<string, string>)[row];
  return !!key && isRealData() && flags?.[key] !== true;
};
/** Every flag above, once each. */
export const ALL_READY_FLAGS = [...new Set<string>([...Object.values(READY_FLAGS), ...Object.values(READY_PAGES), CREATORS_APPLY_FLAG, BOOST_FLAG, ...Object.values(PLAN_SOON_FLAGS)])];
