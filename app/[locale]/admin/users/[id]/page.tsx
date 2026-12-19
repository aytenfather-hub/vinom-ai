import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { UserDetailPage } from '@/components/admin/user-detail';

/**
 * Real mode: the user is loaded by the client from /api/admin/users/:id (admin + 2FA, real data; a missing user
 * shows its own "not found" state). Demo mode keeps the in-memory lookup.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations('admin.nav');
  const p = isRealData() ? undefined : getDb().profiles.get(id);
  return { title: p ? `${p.displayName} · ${t('users')}` : t('users') };
}

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (isRealData()) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  } else if (!getDb().users.has(id)) notFound();
  return <UserDetailPage id={id} />;
}
