import { getTranslations } from 'next-intl/server';
import { LEGAL_PATHS } from '@/config/company';
import { parseTrackingIds, usesAdvertising, usesAnalytics } from '@/lib/tracking/ids';
import { ConsentBanner, type ConsentCopy } from './consent-banner';
import { AdTracking } from './ad-tracking';

const KEYS = [
  'title', 'body', 'policy', 'accept', 'reject', 'manage', 'manageTitle', 'manageBody', 'save', 'alwaysOn', 'never',
  'necessaryTitle', 'necessaryBody', 'preferencesTitle', 'preferencesBody', 'analyticsTitle', 'analyticsBody',
  'advertisingTitle', 'advertisingBody',
] as const;

/**
 * Server half: reads the copy here so the banner needs no client message namespace on any route. When ad/analytics
 * IDs are set (Hostinger env: GA4_MEASUREMENT_ID, GOOGLE_ADS_ID, META_PIXEL_ID…), the banner says so and offers those
 * choices, and AdTracking loads them only after a yes. Without IDs nothing changes: no tracker exists.
 */
export async function ConsentMount() {
  const t = await getTranslations('legal.consent');
  const ids = parseTrackingIds(process.env);
  const offers = { analytics: usesAnalytics(ids), advertising: usesAdvertising(ids) };
  const copy = Object.fromEntries(KEYS.map((k) => [k, t(k)])) as unknown as ConsentCopy;
  // only what really runs: Google Analytics alone says so; any ad tool brings the full Google/Meta text
  if (ids) {
    copy.body = t('bodyTracking');
    if (offers.analytics && !offers.advertising) copy.body = t('bodyAnalyticsOnly');
    if (offers.analytics) copy.analyticsBody = t('analyticsBodyTracking');
    if (offers.advertising) copy.advertisingBody = t('advertisingBodyTracking');
  }
  return (
    <>
      <ConsentBanner copy={copy} policyHref={LEGAL_PATHS.cookies} offersAdvertising={offers.advertising} />
      {ids ? <AdTracking ids={ids} /> : null}
    </>
  );
}
