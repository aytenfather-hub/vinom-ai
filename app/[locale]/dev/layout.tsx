import { notFound } from 'next/navigation';
import { ScopedMessages } from '@/components/providers/scoped-messages';
import { devToolsAllowed } from '@/lib/env';

/** Internal dev pages (sitemap, motion lab): local development only, never in a production build. */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (!devToolsAllowed()) notFound();
  return <ScopedMessages group="dev">{children}</ScopedMessages>;
}
