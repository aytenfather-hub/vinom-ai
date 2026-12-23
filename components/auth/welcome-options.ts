/**
 * The welcome questions (8 steps), shared by the flow (client), POST /api/onboarding/welcome and the admin stats.
 * Pure data: safe on client and server. Every answer is optional: each step can be skipped, or all of them.
 */
import { INTERESTS, type Interest } from './onboarding-options';
import { staffOnlySection, type FlagValues } from '@/config/availability';
import { isRealData } from '@/lib/env';

export const USAGES = ['personal', 'work', 'business', 'school'] as const;
export const GOALS = ['social', 'sell', 'clients', 'create', 'learn'] as const;
export const EXPERIENCES = ['new', 'some', 'pro'] as const;
export const HEARD = ['tiktok', 'instagram', 'x', 'youtube', 'snapchat', 'google', 'friend', 'ai', 'other'] as const;
export const HEARD_AI = ['chatgpt', 'claude', 'gemini', 'perplexity', 'copilot', 'other'] as const;
export const PAINS = ['price', 'quality', 'time', 'arabic', 'tools', 'learning'] as const;
export { INTERESTS };

export type Usage = (typeof USAGES)[number];
export type Goal = (typeof GOALS)[number];
export type Experience = (typeof EXPERIENCES)[number];
export type Heard = (typeof HEARD)[number];
export type HeardAi = (typeof HEARD_AI)[number];
export type Pain = (typeof PAINS)[number];

/** The steps in order. The last one (finish) is not a question and cannot be skipped. */
export const WELCOME_STEPS = ['usage', 'goal', 'experience', 'try', 'heard', 'pain', 'username', 'finish'] as const;
export type WelcomeStep = (typeof WELCOME_STEPS)[number];
export const QUESTION_STEPS = WELCOME_STEPS.filter((s) => s !== 'finish') as Exclude<WelcomeStep, 'finish'>[];

/** What a customer sees when nothing was chosen (settings, the app home). */
export const DEFAULT_EXPERIENCE: Experience = 'some';

/** The feature that answers each pain: shown as a card under the question, with a link that works today. */
export const PAIN_FEATURE: Record<Pain, { href: string }> = {
  price: { href: '/pricing' },
  quality: { href: '/models' },
  time: { href: '/app/apps' },
  arabic: { href: '/app/audio?tab=tts' },
  tools: { href: '/app/image' },
  learning: { href: '/help/create-your-first-image' },
};

/** Where each interest leads (the app home's «For you» row). Interests that point at a hidden studio are left out. */
export const INTEREST_HREF: Record<Interest, string> = {
  images: '/app/image',
  video: '/app/video',
  ads: '/app/apps/product-ad',
  film: '/app/film',
  music: '/app/audio?tab=music',
  voice: '/app/audio?tab=tts',
  arabic: '/app/audio?tab=tts',
  social: '/app/apps',
  characters: '/app/characters',
  design: '/app/image',
};

export interface WelcomeAnswers {
  usage?: Usage;
  goal?: Goal;
  experience?: Experience;
  interests?: Interest[];
  heardFrom?: Heard;
  heardAi?: HeardAi;
  pain?: Pain;
  /** the @name the customer kept or picked on the username step */
  username?: string;
  skipped: Exclude<WelcomeStep, 'finish'>[];
  skippedAll: boolean;
}

/** App home «Picked for you»: fixed picks per experience level ('some' has none: it only shows the person's own interests). */
export const LEVEL_PICKS: Record<Experience, { key: string; href: string }[]> = {
  new: [
    { key: 'guide', href: '/help/create-your-first-image' },
    { key: 'apps', href: '/app/apps' },
    { key: 'presets', href: '/presets' },
    { key: 'image', href: '/app/image' },
  ],
  some: [],
  pro: [
    { key: 'canvas', href: '/app/canvas' },
    { key: 'compare', href: '/app/compare' },
    { key: 'edit', href: '/app/edit' },
    { key: 'characters', href: '/app/characters' },
  ],
};

/** The links one person sees, in order, without repeats and without staff-only studios (at most 8). */
export function forYouLinks(level: Experience, interests: string[]): { key: string; href: string; interest?: Interest }[] {
  const out: { key: string; href: string; interest?: Interest }[] = [...LEVEL_PICKS[level]];
  for (const k of interests) {
    if (!(k in INTEREST_HREF)) continue;
    const href = INTEREST_HREF[k as Interest];
    if (staffOnlySection(href) || out.some((x) => x.href === href)) continue;
    out.push({ key: `interest.${k}`, href, interest: k as Interest });
  }
  return out.slice(0, 8);
}

/** The welcome questions and what they change (app home row, Settings → experience): flag, or the per-person test row. */
export const WELCOME_FLAG = 'onboarding.welcome_v2';
/** One named account can see it before everyone (like payments.tester): `onboarding.welcome_v2.tester:<user id>`. */
export const welcomeTesterFlag = (userId: string) => `${WELCOME_FLAG}.tester:${userId}`;
/** Client side: /api/catalog answers this flag for the viewer (on for everyone, or on for this tester). Demo: on. */
export const welcomeShown = (flags: FlagValues | undefined) => !isRealData() || flags?.[WELCOME_FLAG] === true;
