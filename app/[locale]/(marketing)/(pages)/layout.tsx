import { setRequestLocale } from 'next-intl/server';
import { ScopedMessages } from '@/components/providers/scoped-messages';

/** Every public page but the home page: the strings their client parts read (the home page sends its own, fewer). */
export default async function PagesLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <ScopedMessages group="marketing">{children}</ScopedMessages>;
}
