import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getShare } from '@/lib/server/library';
import { MediaTile } from '@/components/media/media-tile';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

type Props = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'assets' });
  return { title: t('share.title'), robots: { index: false } };
}

/** Public read-only view of a share link created from Assets. */
export default async function SharePage({ params }: Props) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const share = getShare(token);
  if (!share) notFound();
  const t = await getTranslations('assets');
  return (
    <section className="container-page py-10 md:py-16">
      <p className="t-caption text-text-muted">{t('share.eyebrow')}</p>
      <h1 className="mt-2 t-display-m">{t('share.title')}</h1>
      {share.owner ? (
        <p className="mt-2 t-body text-text-muted">
          {t('share.by')} <Link href={`/u/${share.owner.username}`} className="text-text underline-offset-2 hover:underline">@{share.owner.username}</Link>
        </p>
      ) : null}
      {share.items.length === 0 ? (
        <p className="mt-10 t-body text-text-muted">{t('share.empty')}</p>
      ) : (
        <div className="mt-8 columns-2 gap-3 md:columns-3 lg:columns-4">
          {share.items.map((a) => (
            <figure key={a.id} className="mb-3 break-inside-avoid">
              <MediaTile kind={a.kind} src={a.url} poster={a.thumbUrl} width={a.width} height={a.height} controls={a.kind !== 'image'} />
              <figcaption className="mt-1 truncate t-caption text-text-muted">{a.name}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <div className="mt-10"><Button asChild variant="primary"><Link href="/signup">{t('share.cta')}</Link></Button></div>
    </section>
  );
}
