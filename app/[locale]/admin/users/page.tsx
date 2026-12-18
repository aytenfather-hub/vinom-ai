import { getTranslations, setRequestLocale } from 'next-intl/server';
import { UsersPage } from '@/components/admin/users';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('users') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <UsersPage />;
}
