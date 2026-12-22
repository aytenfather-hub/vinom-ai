import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import groups from '@/config/client-namespaces.json';
import { dataMode } from '@/lib/env';

export type MessageGroup = Exclude<keyof typeof groups, 'rest'>;

/** Picks the message paths the browser needs for one route group (computed by scripts/client-namespaces.mjs). */
export async function pickMessages(group: MessageGroup) {
  const all = (await getMessages()) as Record<string, unknown>;
  // the demo user switcher (namespace `dev`) is only rendered in demo mode; with real data its strings stay on the server
  const base = dataMode() === 'demo' ? groups.base : groups.base.filter((p) => p !== 'dev' && !p.startsWith('dev.'));
  return pickPaths(all, [...base, ...(group === 'base' ? [] : groups[group])]);
}

type Tree = { [k: string]: unknown };
/**
 * Copies only the given dotted paths ('settings.nav', 'common') out of the full messages. The deepest
 * picked node keeps its original object, so a subtree sent by two nested providers is serialized once.
 */
export function pickPaths(all: Tree, paths: string[]): Tree {
  const out: Tree = {};
  // drop paths covered by a shorter one, so the copy only ever writes into objects it created
  const list = [...new Set(paths)].filter((p, _, all2) => !all2.some((q) => q !== p && p.startsWith(q + '.')));
  for (const p of list) {
    const parts = p.split('.');
    let src: unknown = all;
    for (const k of parts) src = src && typeof src === 'object' ? (src as Tree)[k] : undefined;
    if (src === undefined) continue;
    let dst = out;
    for (const k of parts.slice(0, -1)) {
      if (!dst[k] || typeof dst[k] !== 'object') dst[k] = {};
      dst = dst[k] as Tree;
    }
    dst[parts[parts.length - 1]] = src;
  }
  return out;
}

/**
 * Sends only the translation namespaces this route group's client components use, instead of every
 * namespace on every page (keeps the HTML/RSC payload small). Server components are unaffected:
 * they read all messages through getTranslations().
 */
export async function ScopedMessages({ group, children }: { group: MessageGroup; children: React.ReactNode }) {
  return <NextIntlClientProvider messages={await pickMessages(group)}>{children}</NextIntlClientProvider>;
}
