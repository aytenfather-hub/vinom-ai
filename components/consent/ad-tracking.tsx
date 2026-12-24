'use client';
import * as React from 'react';
import { usePathname } from 'next/navigation';
import type { TrackingIds } from '@/lib/tracking/ids';
import { readConsent, type Consent } from './consent-store';

/**
 * Google Analytics 4, Google Ads and the Meta Pixel, loaded only after the visitor's choice in the cookie banner:
 * analytics → GA4; advertising → Google Ads and Meta. Google runs in Consent Mode v2 (everything denied until the
 * update). Nothing is requested at all (not even the switch) before a yes. Turning a choice off later denies it
 * at once and removes those cookies. The `ads.tracking` switch (asked once per session) stops all of them.
 *
 * Events: page views on every navigation; `sign_up` once after an e-mail confirmation or a first Google/Apple
 * sign-in (cookie vinom_conv set by /api/auth/callback); `purchase` with the real paid amount on Stripe's return
 * (?checkout=success&order=…, read from /api/tracking/conversion once the webhook marked the order paid).
 */
type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: ((...a: unknown[]) => void) & { callMethod?: unknown; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown } ; _fbq?: unknown };
const w = () => window as W;

const SWITCH_KEY = 'vinom_trk';
async function switchOn(): Promise<boolean> {
  try {
    const c = sessionStorage.getItem(SWITCH_KEY);
    if (c) return c === '1';
    const r = await fetch('/api/tracking', { credentials: 'omit' });
    const on = r.ok && (await r.json()).on === true;
    sessionStorage.setItem(SWITCH_KEY, on ? '1' : '0');
    return on;
  } catch {
    return false;
  }
}

function addScript(src: string) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function googleConsent(c: Pick<Consent, 'analytics' | 'advertising'>) {
  const ad = c.advertising ? 'granted' : 'denied';
  return { analytics_storage: c.analytics ? 'granted' : 'denied', ad_storage: ad, ad_user_data: ad, ad_personalization: ad };
}

function startGoogle(ids: TrackingIds, c: Consent) {
  const win = w();
  if (!win.gtag) {
    win.dataLayer = win.dataLayer || [];
    // gtag must push `arguments` itself (Google's loader reads it), so it is a plain function
    win.gtag = function gtag() { // eslint-disable-next-line prefer-rest-params
      (win.dataLayer as unknown[]).push(arguments);
    };
    win.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', wait_for_update: 500 });
    win.gtag('js', new Date());
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent((ids.ga4 ?? ids.googleAds)!)}`);
  }
  win.gtag('consent', 'update', googleConsent(c));
  if (c.analytics && ids.ga4) win.gtag('config', ids.ga4, { send_page_view: false, anonymize_ip: true });
  if (c.advertising && ids.googleAds) win.gtag('config', ids.googleAds, { send_page_view: false });
}

function startMeta(id: string) {
  const win = w();
  if (win.fbq) { win.fbq('consent', 'grant'); return; }
  const q: unknown[] = [];
  const fbq = ((...a: unknown[]) => { if (fbq.callMethod) (fbq.callMethod as (...x: unknown[]) => void)(...a); else q.push(a); }) as NonNullable<W['fbq']>;
  fbq.queue = q; fbq.push = fbq; fbq.loaded = true; fbq.version = '2.0';
  win.fbq = fbq; win._fbq = fbq;
  addScript('https://connect.facebook.net/en_US/fbevents.js');
  fbq('consent', 'grant');
  fbq('init', id);
}

const OPTIONAL_COOKIES = /^(_ga|_ga_[A-Z0-9]+|_gid|_gat.*|_gcl_[a-z]+|_fbp|_fbc)$/;
function dropCookies(kind: 'analytics' | 'advertising') {
  for (const part of document.cookie.split('; ')) {
    const name = part.split('=')[0];
    if (!OPTIONAL_COOKIES.test(name)) continue;
    const isAds = /^(_gcl_|_fbp|_fbc)/.test(name);
    if ((kind === 'advertising') !== isAds) continue;
    for (const domain of ['', `; domain=${location.hostname}`, `; domain=.${location.hostname.replace(/^www\./, '')}`]) {
      document.cookie = `${name}=; path=/; max-age=0${domain}`;
    }
  }
}

function takeCookie(name: string): string | null {
  const hit = document.cookie.split('; ').find((p) => p.startsWith(`${name}=`));
  if (!hit) return null;
  document.cookie = `${name}=; path=/; max-age=0`;
  return decodeURIComponent(hit.slice(name.length + 1));
}

export function AdTracking({ ids }: { ids: TrackingIds }) {
  const pathname = usePathname();
  const [consent, setConsent] = React.useState<Consent | null>(null);
  const [live, setLive] = React.useState<{ analytics: boolean; advertising: boolean } | null>(null);
  const started = React.useRef({ google: false, meta: false });

  React.useEffect(() => {
    setConsent(readConsent());
    const on = () => setConsent(readConsent());
    window.addEventListener('vinom:consent', on);
    return () => window.removeEventListener('vinom:consent', on);
  }, []);

  // load, update or withdraw after each choice
  React.useEffect(() => {
    if (!consent) return;
    const a = consent.analytics && !!ids.ga4;
    const d = consent.advertising && !!(ids.googleAds || ids.metaPixel);
    const win = w();
    if (!a && !d) {
      if (started.current.google) win.gtag?.('consent', 'update', googleConsent({ analytics: false, advertising: false }));
      if (started.current.meta) win.fbq?.('consent', 'revoke');
      dropCookies('analytics'); dropCookies('advertising');
      setLive(null);
      return;
    }
    let cancelled = false;
    void switchOn().then((on) => {
      if (cancelled || !on) return;
      if ((a && ids.ga4) || (d && ids.googleAds) || started.current.google) { startGoogle(ids, consent); started.current.google = true; }
      if (d && ids.metaPixel) { startMeta(ids.metaPixel); started.current.meta = true; }
      else if (started.current.meta) win.fbq?.('consent', 'revoke');
      if (!a) dropCookies('analytics');
      if (!d) dropCookies('advertising');
      setLive({ analytics: a, advertising: d });
    });
    return () => { cancelled = true; };
  }, [consent, ids]);

  // a page view on every navigation, then the one-time conversions waiting for this page
  React.useEffect(() => {
    if (!live) return;
    const win = w();
    const sendTo = [live.analytics ? ids.ga4 : null, live.advertising ? ids.googleAds : null].filter(Boolean);
    if (sendTo.length) win.gtag?.('event', 'page_view', { page_location: location.href, page_title: document.title, send_to: sendTo });
    if (live.advertising && ids.metaPixel) win.fbq?.('track', 'PageView');

    if (takeCookie('vinom_conv') === 'signup') {
      if (live.analytics && ids.ga4) win.gtag?.('event', 'sign_up', { send_to: ids.ga4 });
      if (live.advertising && ids.googleAds && ids.googleAdsSignupLabel) win.gtag?.('event', 'conversion', { send_to: `${ids.googleAds}/${ids.googleAdsSignupLabel}` });
      if (live.advertising && ids.metaPixel) win.fbq?.('track', 'CompleteRegistration');
    }

    const sp = new URLSearchParams(location.search);
    const order = sp.get('checkout') === 'success' ? sp.get('order') : null;
    if (!order || localStorage.getItem(`vinom_conv_order:${order}`)) return;
    let stop = false;
    const tries = [3000, 8000, 16000, 30000];
    const check = async (i: number) => {
      if (stop || i >= tries.length) return;
      try {
        const r = await fetch(`/api/tracking/conversion?order=${encodeURIComponent(order)}`);
        const j = r.ok ? await r.json() : null;
        if (j?.paid && typeof j.value === 'number' && j.value > 0 && /^[A-Z]{3}$/.test(j.currency)) {
          localStorage.setItem(`vinom_conv_order:${order}`, '1');
          if (live.analytics && ids.ga4) win.gtag?.('event', 'purchase', { send_to: ids.ga4, transaction_id: order, value: j.value, currency: j.currency });
          if (live.advertising && ids.googleAds && ids.googleAdsPurchaseLabel) win.gtag?.('event', 'conversion', { send_to: `${ids.googleAds}/${ids.googleAdsPurchaseLabel}`, transaction_id: order, value: j.value, currency: j.currency });
          if (live.advertising && ids.metaPixel) win.fbq?.('track', 'Purchase', { value: j.value, currency: j.currency }, { eventID: order });
          return;
        }
        if (r.status === 404 || r.status === 400 || r.status === 401) return;
      } catch { /* try again */ }
      setTimeout(() => void check(i + 1), tries[i]);
    };
    const t = setTimeout(() => void check(0), tries[0]);
    return () => { stop = true; clearTimeout(t); };
  }, [live, pathname, ids]);

  return null;
}
