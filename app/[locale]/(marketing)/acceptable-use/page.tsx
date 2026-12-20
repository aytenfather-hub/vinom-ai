import { permanentRedirect } from 'next/navigation';
import { pathPrefix } from '@/i18n/routing';

/** Moved to /legal/acceptable-use (official texts). Old links and bookmarks land on the new page. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  permanentRedirect(`${pathPrefix(locale)}/legal/acceptable-use`);
}
