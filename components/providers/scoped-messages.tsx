import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import groups from '@/config/client-namespaces.json';

export type MessageGroup = Exclude<keyof typeof groups, 'rest'>;

/** Picks the namespaces the browser needs for one route group (computed by scripts/client-namespaces.mjs). */
export async function pickMessages(group: MessageGroup) {
  const all = (await getMessages()) as Record<string, unknown>;
  const names = new Set<string>([...groups.base, ...(group === 'base' ? [] : groups[group])]);
  return Object.fromEntries(Object.entries(all).filter(([ns]) => names.has(ns)));
}

/**
 * Sends only the translation namespaces this route group's client components use, instead of every
 * namespace on every page (keeps the HTML/RSC payload small). Server components are unaffected:
 * they read all messages through getTranslations().
 */
export async function ScopedMessages({ group, children }: { group: MessageGroup; children: React.ReactNode }) {
  return <NextIntlClientProvider messages={await pickMessages(group)}>{children}</NextIntlClientProvider>;
}
