import 'server-only';
import { isRealData } from '@/lib/env';
import { ALL_READY_FLAGS, CREATORS_APPLY_FLAG, READY_PAGES, notReady, pageNotReady, type FlagValues } from '@/config/availability';
import { featureOn } from '@/lib/server/gen/agents';
import { tools, type ToolDef } from '@/lib/catalog/tools';

/** The on/off of every READY flag (config/availability). No database answer: all off, so nothing unfinished shows. */
export async function readyFlags(): Promise<FlagValues> {
  if (!isRealData()) return {};
  const keys = ALL_READY_FLAGS;
  const on = await Promise.all(keys.map((k) => featureOn(k).catch(() => false)));
  return Object.fromEntries(keys.map((k, i) => [k, on[i]]));
}

/** Slugs of the tools hidden from customers right now. */
export async function hiddenTools(): Promise<string[]> {
  const flags = await readyFlags();
  return tools.filter((t) => notReady(t.slug, flags)).map((t) => t.slug);
}

/** The tools a customer sees right now. */
export async function shownTools(): Promise<ToolDef[]> {
  const hidden = new Set(await hiddenTools());
  return tools.filter((t) => !hidden.has(t.slug));
}

/** Paths of the public pages hidden right now (config/availability READY_PAGES). */
export async function hiddenPages(): Promise<string[]> {
  const flags = await readyFlags();
  return Object.keys(READY_PAGES).filter((p) => pageNotReady(p, flags));
}

/** Is the creator programme's online form open? (otherwise people apply by email) */
export async function creatorsApplyOpen(): Promise<boolean> {
  return (await readyFlags())[CREATORS_APPLY_FLAG] === true || !isRealData();
}
