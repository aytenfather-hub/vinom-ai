import { getTranslations } from 'next-intl/server';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Icon } from '@/components/ui/icon';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { editTools, getTool, type EditToolSlug } from '@/lib/catalog/tools';
import { editToolUnit } from '@/lib/catalog/tool-prices';
import { displayTable } from '@/lib/server/display-prices';
import { hiddenTools } from '@/lib/server/ready';
import { sampleImages, sampleVideos } from '@/lib/samples';
import { l10n } from '@/lib/utils';
import { checkerboard, editToolKind } from './tool-config';
import { EditorLink } from '@/components/editor/editor-link';
import { SampleImage } from '@/components/media/sample-media';

/** "After" half of each hub card cover — a CSS hint of what the tool does (the real result comes from the job). */
const coverAfter: Record<EditToolSlug, string> = {
  'upscale-image': 'contrast(1.1) saturate(1.1)',
  'upscale-video': 'contrast(1.1) saturate(1.1)',
  'remove-bg': '',
  inpaint: 'saturate(1.1)',
  outpaint: 'saturate(1.05)',
  relight: 'sepia(.35) saturate(1.3) brightness(1.08)',
  stabilize: 'none',
  color: 'hue-rotate(-18deg) saturate(1.25) contrast(1.15)',
  reframe: 'none',
  compress: 'saturate(.95)',
};
const coverBefore: Partial<Record<EditToolSlug, string>> = { 'upscale-image': 'blur(2px)', 'upscale-video': 'blur(2px)', compress: 'none' };

export async function EditHub({ locale }: { locale: string }) {
  const t = await getTranslations('edit');
  const [{ table }, hidden] = await Promise.all([displayTable(), hiddenTools()]);
  // tools that do not run for real yet are hidden until their flag is on (config/availability READY_FLAGS)
  const shown = editTools.filter((x) => !hidden.includes(x));
  const groups: { key: 'image' | 'video'; items: EditToolSlug[] }[] = [
    { key: 'image', items: shown.filter((x) => editToolKind[x] === 'image') },
    { key: 'video', items: shown.filter((x) => editToolKind[x] === 'video') },
  ];
  return (
    <div className="container-page py-6 md:py-10" data-testid="edit-hub">
      <header className="max-w-2xl">
        <h1 className="t-display-l">{t('hub.title')}</h1>
        <p className="mt-3 t-body-l text-text-muted">{t('hub.subtitle')}</p>
        <EditorLink />
      </header>
      {groups.map((g) => (
        <section key={g.key} className="mt-10" aria-labelledby={`edit-${g.key}`}>
          <h2 id={`edit-${g.key}`} className="mb-4 t-label text-text-muted">{t(`hub.${g.key}`)}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {g.items.map((slug, i) => {
              const def = getTool(slug);
              const tb = editToolUnit(slug, table);
              const isVideo = g.key === 'video';
              const cover = isVideo ? sampleVideos[i % sampleVideos.length].poster : sampleImages[[10, 3, 20, 8, 17][i % 5]].file;
              const after = coverAfter[slug];
              return (
                <li key={slug}>
                  <Link href={`/app/edit/${slug}`} className="group flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ultra" data-testid={`edit-tool-${slug}`}>
                    <div className="relative aspect-[4/3] overflow-hidden bg-surface-2" dir="ltr">
                      <SampleImage src={cover} sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.03]" style={{ filter: coverBefore[slug] }} />
                      <div className="absolute inset-y-0 end-0 w-1/2 overflow-hidden" style={slug === 'remove-bg' ? { background: checkerboard } : undefined}>
                        <SampleImage src={cover} sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="absolute inset-y-0 end-0 h-full w-[200%] max-w-none transition-transform duration-300 group-hover:scale-[1.03]"
                          style={slug === 'remove-bg' ? { WebkitMaskImage: 'radial-gradient(ellipse 30% 55% at 50% 56%, black 70%, transparent 71%)', maskImage: 'radial-gradient(ellipse 30% 55% at 50% 56%, black 70%, transparent 71%)' } : { filter: after }} />
                      </div>
                      <span aria-hidden className="absolute inset-y-0 start-1/2 w-0.5 -translate-x-1/2 bg-bone" />
                      <span className="absolute start-2 top-2"><Badge variant="neutral">{t(`hub.${g.key}Badge`)}</Badge></span>
                    </div>
                    <div className="flex flex-1 flex-col gap-1 p-3">
                      <div className="flex items-center gap-2">
                        <Icon name={def?.icon ?? 'sparkles'} className="size-4 shrink-0 text-text-muted" />
                        <h3 className="truncate t-label text-text">{def ? l10n(def.name, locale) : slug}</h3>
                      </div>
                      <p className="line-clamp-2 t-caption text-text-muted">{def ? l10n(def.description, locale) : ''}</p>
                      <div className="mt-auto flex items-center justify-between pt-2">
                        {tb ? <span className="inline-flex items-center gap-1 t-caption text-text-muted">{t('hub.from')} <Credits value={tb.perUnit} className="text-ember-ink" /> / {t(`units.${tb.unit}`)}</span> : <span />}
                        <ArrowRight className="size-4 text-text-muted transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
