import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Wordmark } from '@/components/brand/logo';
import { LocaleSwitcher } from '@/components/layout/locale-switcher';
import { AuthArt, AuthBackdrop } from './auth-art';
import { LegalStrip } from '@/components/company/legal-strip';

/** Minimal auth layout: logo + locale switcher, the form on dark glass over a blurred real still, art panel on desktop. */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('auth.shell');
  const locale = await getLocale();
  return (
    <div className="relative isolate grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <AuthBackdrop />
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-16 items-center justify-between gap-3 px-4 md:px-8">
          <Link href="/" aria-label={t('home')} className="flex items-center"><Wordmark locale={locale} height={24} /></Link>
          <LocaleSwitcher />
        </header>
        <main id="main" className="flex flex-1 items-center justify-center px-4 py-8 md:px-8">
          <div className="vn-glass-hero w-full max-w-[440px] rounded-xl border border-line bg-surface-1 p-6 md:p-8">{children}</div>
        </main>
        <LegalStrip className="px-4 pb-6 pt-2 md:px-8" />
      </div>
      <aside className="hidden p-3 lg:block" aria-hidden>
        <div className="sticky top-3 h-[calc(100dvh-24px)]"><AuthArt /></div>
      </aside>
    </div>
  );
}
