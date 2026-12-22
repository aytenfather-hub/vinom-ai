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
