import { pathPrefix } from '@/i18n/routing';
import { ScopedMessages } from '@/components/providers/scoped-messages';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { AppHeader } from '@/components/layout/app-header';
import { ImpersonationBar } from '@/components/layout/impersonation-bar';
import { ComingSoonNotice } from '@/components/feedback/coming-soon-notice';

/** Signed-in app shell. Server-side auth check (proxy only does an optimistic cookie check). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const locale = await getLocale();
  if (!user) redirect(`${pathPrefix(locale)}/login`);
  return (
    <ScopedMessages group="app">
    <div className="flex min-h-dvh flex-col">
      {user.impersonator ? <ImpersonationBar /> : null}
      <AppHeader />
      <ComingSoonNotice />
      <main id="main" className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
    </ScopedMessages>
  );
}
