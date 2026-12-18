import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { AppHome } from '@/components/library/app-home';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'app' });
  return { title: t('meta.title') };
}

/** Signed-in home: greeting, quick create, featured tools, continue, trending, what's new. */
export default async function AppHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getSessionUser();
  const db = getDb();
  const prof = user ? db.profiles.get(user.id) : undefined;
  const tz = (user && db.preferences.get(user.id)?.timeZone) || 'Asia/Riyadh';
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date()));
  const period = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const firstName = (prof?.displayName ?? '').split(/[\s(]/)[0] || prof?.username || '';
  return <AppHome name={firstName} period={period} />;
}
