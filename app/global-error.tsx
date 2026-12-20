'use client';
import * as React from 'react';
import { fontVars } from './fonts';
import { CompanyLine } from '@/components/company/company-line';
import './globals.css';

/**
 * Last-resort error page (root layout crashed). Renders its own <html>/<body> and can't use next-intl,
 * so the copy is static and bilingual. Locale/dir are inferred from the URL.
 */
const COPY = {
  en: { title: 'Something broke', body: 'Our side, not yours. The team has been notified — try again in a moment.', retry: 'Try again', home: 'Back home', ref: 'Reference:' },
  ar: { title: 'صار عطل', body: 'المشكلة عندنا مو عندك. وصل التنبيه للفريق — حاول بعد لحظات.', retry: 'حاول مرة ثانية', home: 'الرئيسية', ref: 'المرجع:' },
};
const SPARK = 'M80 11 C80.968 19.58 82.42 21.032 91 22 C82.42 22.968 80.968 24.42 80 33 C79.032 24.42 77.58 22.968 69 22 C77.58 21.032 79.032 19.58 80 11 Z';

export default function GlobalError({ error, retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  const [lang, setLang] = React.useState<'en' | 'ar'>('en');
  React.useEffect(() => {
    console.error(error);
    if (/^\/ar(\/|$)/.test(window.location.pathname)) setLang('ar');
  }, [error]);
  const c = COPY[lang];
  const other = COPY[lang === 'ar' ? 'en' : 'ar'];
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-theme="dark" className={fontVars}>
      <body>
        <title>{`${c.title} · VINOM AI`}</title>
        <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-ink px-4 py-16 text-center text-text">
          <div className="relative grid place-items-center" aria-hidden>
            <span className="font-[family-name:var(--font-display)] text-[clamp(96px,22vw,200px)] font-extrabold leading-none text-surface-3">500</span>
            <svg viewBox="69 11 22 22" className="absolute size-14 text-ember" fill="currentColor"><path d={SPARK} /></svg>
          </div>
          <h1 className="t-display-l">{c.title}</h1>
          <p className="max-w-md t-body-l text-text-muted">{c.body}</p>
          <p className="max-w-md t-body text-text-muted" lang={lang === 'ar' ? 'en' : 'ar'} dir={lang === 'ar' ? 'ltr' : 'rtl'}>{other.body}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => (retry ?? reset)?.()} className="inline-flex h-12 items-center rounded-pill bg-ember px-6 t-label font-bold text-on-ember shadow-ember hover:brightness-110">{c.retry}</button>
            {/* Full reload on purpose: the app shell is broken, so client navigation can't be trusted. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href={lang === 'ar' ? '/ar' : '/en'} className="inline-flex h-12 items-center rounded-md border border-line bg-surface-2 px-6 t-label text-text hover:bg-surface-3">{c.home}</a>
          </div>
          {digest ? <p className="t-caption text-text-muted">{c.ref} <span className="font-mono" dir="ltr">{digest}</span></p> : null}
          <footer className="mt-6 flex flex-col items-center gap-2 t-caption text-text-muted">
            <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href={`/${lang}/legal/terms`} className="hover:text-text">{lang === 'ar' ? 'الشروط' : 'Terms'}</a>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href={`/${lang}/legal/privacy`} className="hover:text-text">{lang === 'ar' ? 'الخصوصية' : 'Privacy'}</a>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href={`/${lang}/legal/cookies`} className="hover:text-text">{lang === 'ar' ? 'الكوكيز' : 'Cookies'}</a>
            </nav>
            <span>© 2026 VINOM AI</span>
            <CompanyLine locale={lang} className="max-w-3xl" />
          </footer>
        </main>
      </body>
    </html>
  );
}
