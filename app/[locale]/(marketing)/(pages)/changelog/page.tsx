import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ChangelogTimeline } from '@/components/content/changelog-timeline';
import { PageHero } from '@/components/content/page-hero';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'content' });
  return { title: t('changelog.meta.title'), description: t('changelog.meta.description'), alternates: alternatesFor(locale, '/changelog') };
}

export default async function ChangelogPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('content');
  return (
    <>
      <PageHero
        eyebrow={t('changelog.eyebrow')}
        title={t('changelog.title')}
        lede={t('changelog.lede')}
        actions={<Button asChild variant="secondary" size="lg"><Link href="/blog">{t('changelog.readBlog')}</Link></Button>}
      />
      <div className="container-page pb-20 pt-4">
        <ChangelogTimeline />
      </div>
    </>
  );
}
