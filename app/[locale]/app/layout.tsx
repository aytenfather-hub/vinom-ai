import { pathPrefix } from '@/i18n/routing';
import { ScopedMessages } from '@/components/providers/scoped-messages';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { AppHeader } from '@/components/layout/app-header';
import { ImpersonationBar } from '@/components/layout/impersonation-bar';
import { ComingSoonNotice } from '@/components/feedback/coming-soon-notice';
import { TrialBanner } from '@/components/credits/trial-banner';
import { ReviewPrompt } from '@/components/reviews/review-prompt';
import { PendingPromptRestore } from '@/components/providers/pending-prompt-restore';
import { Suspense } from 'react';
import { SeedQuery } from '@/components/providers/seed-query';
import { isRealData } from '@/lib/env';
import { buildRealMe } from '@/lib/server/auth/real';
import { buildMe } from '@/lib/server/me';

/** Signed-in app shell. Server-side auth check (proxy only does an optimistic cookie check). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const locale = await getLocale();
  if (!user) redirect(`${pathPrefix(locale)}/login`);
  // the signed-in person's own account (balance, plan, preferences) arrives with the page: the header balance and
  // the low-credit notice paint in place at once instead of pushing the page down when /api/me answers.
  // This HTML is private and never cached (per user); the browser refreshes it by the usual rules.
  const me = isRealData() ? await buildRealMe(user).catch(() => null) : buildMe(user);
  return (
    <ScopedMessages group="app">
    {me ? <SeedQuery queryKey={['me']} data={me} /> : null}
    <div className="flex min-h-dvh flex-col">
      {user.impersonator ? <ImpersonationBar /> : null}
      <AppHeader />
      <TrialBanner />
      <ComingSoonNotice />
      <main id="main" className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
    {user.impersonator ? null : <ReviewPrompt />}
    {user.impersonator ? null : <Suspense fallback={null}><PendingPromptRestore /></Suspense>}
    </ScopedMessages>
  );
}
