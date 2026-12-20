import { getTranslations } from 'next-intl/server';
import { LEGAL_PATHS } from '@/config/company';
import { ConsentBanner, type ConsentCopy } from './consent-banner';

const KEYS = [
  'title', 'body', 'policy', 'accept', 'reject', 'manage', 'manageTitle', 'manageBody', 'save', 'alwaysOn', 'never',
  'necessaryTitle', 'necessaryBody', 'preferencesTitle', 'preferencesBody', 'analyticsTitle', 'analyticsBody',
  'advertisingTitle', 'advertisingBody',
] as const;

/** Server half: reads the copy here so the banner needs no client message namespace on any route. */
export async function ConsentMount() {
  const t = await getTranslations('legal.consent');
  const copy = Object.fromEntries(KEYS.map((k) => [k, t(k)])) as unknown as ConsentCopy;
  return <ConsentBanner copy={copy} policyHref={LEGAL_PATHS.cookies} />;
}
