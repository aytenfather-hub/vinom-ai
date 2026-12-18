import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PaymentsPage } from '@/components/admin/payments';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('payments') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PaymentsPage />;
}
