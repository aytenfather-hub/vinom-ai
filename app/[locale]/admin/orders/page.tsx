import { getTranslations, setRequestLocale } from 'next-intl/server';
import { OrdersPage } from '@/components/admin/orders';

export async function generateMetadata() {
  const t = await getTranslations('admin.nav');
  return { title: t('orders') };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <OrdersPage />;
}
