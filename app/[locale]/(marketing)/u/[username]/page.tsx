import { pathPrefix } from '@/i18n/routing';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { profileByUsername, publicProfile } from '@/lib/server/library';
import { ProfileView } from '@/components/profile/profile-view';

type Props = { params: Promise<{ locale: string; username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, username } = await params;
  const found = profileByUsername(decodeURIComponent(username));
  if (!found) return { title: 'Not found', robots: { index: false } };
  const t = await getTranslations({ locale, namespace: 'profile' });
  const vars = { name: found.prof.displayName, username: found.prof.username };
  return {
    title: t('meta.title', vars),
    description: t('meta.description', vars),
    alternates: { canonical: `${pathPrefix(locale)}/u/${found.prof.username}` },
    openGraph: { title: t('meta.title', vars), description: found.prof.bio || t('meta.description', vars), type: 'profile' },
  };
}

/** Public creator profile (visible signed-out). Only public fields leave the server. */
export default async function ProfilePage({ params }: Props) {
  const { locale, username } = await params;
  setRequestLocale(locale);
  const found = profileByUsername(decodeURIComponent(username));
  if (!found) notFound();
  const viewer = await getSessionUser();
  // private profiles (Settings → Profile) are visible to their owner only
  if (found.prof.publicProfile === false && viewer?.id !== found.prof.userId) notFound();
  return <ProfileView initial={publicProfile(found.prof, found.user, viewer?.id)} signedIn={!!viewer} />;
}
