import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/server/db';
import { UserDetailPage } from '@/components/admin/user-detail';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations('admin.nav');
  const p = getDb().profiles.get(id);
  return { title: p ? `${p.displayName} · ${t('users')}` : t('users') };
}

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!getDb().users.has(id)) notFound();
  return <UserDetailPage id={id} />;
}
