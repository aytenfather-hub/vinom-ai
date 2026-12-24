'use client';

import { useTranslations } from 'next-intl';

/**
 * Before/after of a real VINOM dub (flag audio.dub_example): an invented presenter talking about VINOM in Gulf
 * Arabic (our library voice Hamdan, lip-synced), and the platform's own dub of that clip into English.
 * Plain files from public/; nothing loads until the visitor presses play (preload="none").
 */
export const DUB_EXAMPLE = {
  before: { src: '/samples/videos/dub-vinom-ar.mp4', poster: '/samples/videos/dub-vinom-ar.jpg', lang: 'ar' },
  after: { src: '/samples/videos/dub-vinom-en.mp4', poster: '/samples/videos/dub-vinom-en.jpg', lang: 'en' },
} as const;

export function DubExample() {
  const t = useTranslations('audio.dub.example');
  return (
    <section aria-labelledby="dub-example-title" className="rounded-lg border border-line bg-surface-1 p-4" data-testid="dub-example">
      <h2 id="dub-example-title" className="t-label text-text">{t('title')}</h2>
      <p className="mt-1 t-caption text-text-muted">{t('body')}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-md">
        {(['before', 'after'] as const).map((k) => (
          <figure key={k} className="min-w-0">
            <video
              src={DUB_EXAMPLE[k].src}
              poster={DUB_EXAMPLE[k].poster}
              controls
              playsInline
              preload="none"
              lang={DUB_EXAMPLE[k].lang}
              aria-label={t(k)}
              className="aspect-[4/7] w-full rounded-md bg-surface-3 object-cover"
              data-testid={`dub-example-${k}`}
            />
            <figcaption className="mt-1.5 t-caption text-text">{t(k)}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
