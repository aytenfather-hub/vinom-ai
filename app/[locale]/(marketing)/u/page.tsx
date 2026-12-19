import { redirect } from 'next/navigation';
import { pathPrefix } from '@/i18n/routing';

/** /u with no username (an empty profile link): send people to the creators list instead of a 404. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`${pathPrefix(locale)}/creators`);
}
