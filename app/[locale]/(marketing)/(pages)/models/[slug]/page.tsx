import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge, DemoTag } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { MediaTile } from '@/components/media/media-tile';
import { Section } from '@/components/marketing/section';
import { ModelCard, ModelCover } from '@/components/marketing/model-card';
import { Reveal, SplitReveal } from '@/components/motion/reveal';
import { getModel, models, type ModelDef } from '@/lib/catalog/models';
import { modelBase, quote } from '@/config/pricing';
import { pickAudio, sampleImages, sampleVideos } from '@/lib/samples';
import { l10n } from '@/lib/utils';
import { modelPagesLive, liveSoon, liveHidden, realExamples } from '@/lib/server/model-pages';
import { defaultPriceTable, type PriceTable } from '@/config/price-table';
import { longVideoRun, typicalVideoRun, type VideoRun } from '@/lib/catalog/price-examples';

/** live availability, prices and real examples (flag `models.pages`) refresh every 5 minutes */
export const revalidate = 300;

export function generateStaticParams() {
  return models.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const m = getModel(slug);
  if (!m) return {};
  const t = await getTranslations({ locale, namespace: 'models.meta' });
  return {
    title: t('detailTitle', { name: m.name, kind: m.kind }),
    description: t('detailDescription', { name: m.name, description: l10n(m.description, locale) }),
    alternates: alternatesFor(locale, `/models/${slug}`),
  };
}

const CTX = { planId: 'ultimate', planMaxResolution: '4K', planBoostIncluded: true } as const;

/** Pricing examples, computed with the same pure quote() the server uses. */
type Example = { key: string; total: number; run?: VideoRun };
function examples(m: ModelDef, table?: PriceTable): Example[] {
  // video: runs the model can really make (lengths/resolutions it offers), sound named when it changes the price
  if (m.kind === 'video' && m.slug !== 'wan-animate') {
    const tb = table ?? defaultPriceTable;
    return [typicalVideoRun(m, tb), longVideoRun(m, tb)].flatMap((run, i) => {
      try {
        return [{ key: `run${i}`, run, total: quote('video.create', { model: m.slug, duration: run.duration, resolution: run.resolution, sound: run.sound }, CTX, table).total }];
      } catch { return []; }
    });
  }
  const runs: [string, string, Record<string, unknown>][] =
    m.kind === 'image'
      ? [['image1', 'image.create', { model: m.slug, resolution: '1K', numImages: 1 }], ['image4', 'image.create', { model: m.slug, resolution: '2K', numImages: 4 }]]
      : m.slug === 'wan-animate'
        ? [['motion5', 'video.motion', { model: m.slug, duration: 5, resolution: '720p' }], ['motion10', 'video.motion', { model: m.slug, duration: 10, resolution: '720p' }]]
        : m.slug === 'eleven-flash-v2-5'
            ? [['tts', 'audio.tts', { model: m.slug, chars: 500 }], ['tts2', 'audio.tts', { model: m.slug, chars: 2000 }]]
            : m.slug === 'eleven-music'
              ? [['music30', 'audio.music', { model: m.slug, duration: 30 }], ['music120', 'audio.music', { model: m.slug, duration: 120 }]]
              : [['sfx1', 'audio.sfx', { model: m.slug, variations: 1, duration: 5 }], ['sfx4', 'audio.sfx', { model: m.slug, variations: 4, duration: 5 }]];
  return runs.flatMap(([key, tool, p]) => {
    try { return [{ key, total: quote(tool, p, CTX, table).total }]; } catch { return []; }
  });
}

function samples(m: ModelDef) {
  // distinct sample media per model (rotates through the whole sample set)
  if (m.kind === 'video') return [0, 1, 2, 3, 4, 5].map((i) => ({ kind: 'video' as const, ...sampleVideos[(m.order + i) % sampleVideos.length] }));
  if (m.kind === 'image') return [0, 1, 2, 3, 4, 5].map((i) => ({ kind: 'image' as const, poster: undefined, ...sampleImages[(m.order * 6 + i * 4) % sampleImages.length] }));
  return [];
}

export default async function ModelPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const m = getModel(slug);
  if (!m) notFound();
  const t = await getTranslations('models');
  const tc = await getTranslations('common');
  const live = await modelPagesLive();
  const base = (live?.table.modelBase ?? modelBase)[m.slug];
  const soon = live ? liveSoon(live, m) : !!m.comingSoon;
  const ex = soon ? [] : examples(m, live?.table);
  const real = live && !soon && m.kind !== 'audio' ? await realExamples(m.slug) : [];
  const media = soon ? [] : real.length ? real.map((r) => ({ kind: r.kind as 'image' | 'video', file: r.url, poster: r.thumbUrl, width: r.width, height: r.height, real: true })) : samples(m).map((x) => ({ ...x, real: false }));
  const audioKind = m.slug === 'eleven-music' ? 'music' : m.slug === 'eleven-sfx' ? 'sfx' : 'voice';
  const audio = m.kind === 'audio' && !soon ? [...new Map([0, 1, 2, 3].map((i) => pickAudio(audioKind, `${m.slug}-${i}`)).map((a) => [a.file, a])).values()] : [];
  const related = models.filter((x) => x.kind === m.kind && x.slug !== m.slug && (!live || (!liveHidden(live, x) && !liveSoon(live, x)))).sort((a, b) => a.order - b.order).slice(0, 4);
  const specs: [string, string][] = [];
  if (m.resolutions.length) specs.push([t('detail.resolutions'), m.resolutions.join(' · ')]);
  if (m.aspectRatios.length) specs.push([t('detail.ratios'), m.aspectRatios.filter((r) => r !== 'auto').join(' · ')]);
  if (m.durations?.length) specs.push([t('detail.durations'), m.durations.map((d) => `${d}s`).join(' · ')]);
  if (m.maxImages) specs.push([t('detail.maxImages'), `1–${m.maxImages}`]);
  if (m.speedSec) specs.push([t('detail.speed'), t('detail.speedValue', { s: m.speedSec })]);

  return (
    <>
      <Section className="pb-8 pt-8 md:pb-12 md:pt-10">
        <Link href="/models" className="mb-6 inline-flex h-10 items-center gap-1.5 rounded-md t-label text-text-muted hover:text-text" data-testid="model-back">
          <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />{t('detail.back')}
        </Link>
        <div className="grid items-start gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-12">
          <div className="relative aspect-video overflow-hidden rounded-lg border border-line">
            <ModelCover model={m} priority sizes="(min-width: 1024px) 50vw, 100vw" />
          </div>
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="t-label uppercase tracking-[.14em] text-text-muted">{t(`kind.${m.kind}`)}</span>
              {soon ? <Badge variant="outline">{t('comingSoon')}</Badge> : m.tags.map((tag) => <Badge key={tag} variant={tag === 'new' ? 'new' : tag === 'pro' ? 'pro' : 'neutral'}>{t(`tags.${tag}`)}</Badge>)}
              {m.demo && !soon ? <DemoTag label={t('demo')} /> : null}
            </div>
            <SplitReveal as="h1" trigger="load" className="t-display-l">{m.name}</SplitReveal>
            <p className="t-body-l text-text-muted">{l10n(m.long, locale)}</p>
            {base ? (
              <div className="flex flex-wrap items-baseline gap-2 rounded-md bg-surface-1 px-4 py-3">
                <Credits value={base.perUnit} className="text-[20px] text-ember-ink" />
                <span className="t-body text-text">{t(`unit.${base.unit}`)}</span>
                <span className="t-caption text-text-muted">{t(`unitNote.${m.kind === 'audio' && base.unit === 'second' ? 'audioSecond' : base.unit}`)}</span>
              </div>
            ) : null}
            {soon ? (
              <div className="flex flex-col gap-2">
                <Button variant="secondary" size="xl" disabled className="w-full sm:w-auto" data-testid="model-try"><Clock />{t('comingSoon')}</Button>
                <p className="t-caption text-text-muted">{t('detail.unavailable')}</p>
              </div>
            ) : (
              <Button asChild variant="primary" size="xl" className="w-full sm:w-auto sm:self-start" data-testid="model-try">
                <Link href={`/app/${m.kind}?model=${m.slug}`}>{t('detail.tryNow', { name: m.name })}<ArrowRight className="rtl:-scale-x-100" /></Link>
              </Button>
            )}
          </div>
        </div>
      </Section>

      <Section className="py-8 md:py-12">
        <Reveal className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-5">
            <h2 className="t-label uppercase tracking-[.12em] text-text-muted">{t('detail.capabilities')}</h2>
            <ul className="flex flex-wrap gap-2">
              {m.capabilities.map((c) => <li key={c} className="rounded-sm bg-surface-2 px-2.5 py-1.5 t-caption text-text">{t(`caps.${c}`)}</li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-5">
            <h2 className="t-label uppercase tracking-[.12em] text-text-muted">{t('detail.specs')}</h2>
            {specs.length ? (
              <dl className="flex flex-col gap-2">
                {specs.map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-3 t-caption">
                    <dt className="shrink-0 text-text-muted">{k}</dt>
                    <dd className="text-end font-mono text-text" dir="ltr">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className="t-caption text-text-muted">{t('comingSoon')}</p>}
          </div>
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-5">
            <h2 className="t-label uppercase tracking-[.12em] text-text-muted">{t('detail.pricing')}</h2>
            {ex.length ? (
              <ul className="flex flex-col gap-2">
                {ex.map((e) => (
                  <li key={e.key} className="flex items-center justify-between gap-3 t-caption">
                    <span className="text-text-muted">{e.run ? t(e.run.sound ? 'example.videoRunSound' : e.run.soundMatters ? 'example.videoRunSilent' : 'example.videoRun', { s: e.run.duration, res: e.run.resolution }) : t(`example.${e.key}`)}</span>
                    <Credits value={e.total} className="text-ember-ink" />
                  </li>
                ))}
              </ul>
            ) : <p className="t-caption text-text-muted">{t('comingSoon')}</p>}
            <p className="mt-auto t-caption text-text-muted">{t('detail.pricingNote')}</p>
          </div>
        </Reveal>
      </Section>

      {media.length || audio.length ? (
        <Section className="py-8 md:py-12" labelledBy="samples-title">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
            <h2 id="samples-title" className="t-display-m">{t('detail.samples')}</h2>
            <span className="t-caption text-text-muted">{real.length ? t('detail.realNote') : t('detail.samplesNote')}</span>
          </div>
          {media.length ? (
            <Reveal className="columns-2 gap-3 md:columns-3 [&>*]:mb-3" stagger={0.05}>
              {media.map((s, i) => (
                <div key={i} className="relative break-inside-avoid">
                  <MediaTile kind={s.kind} src={s.file} poster={s.poster} width={s.width} height={s.height} alt={`${m.name} sample ${i + 1}`} />
                  {s.real ? null : <DemoTag label={tc('demo')} className="absolute end-2 top-2" />}
                </div>
              ))}
            </Reveal>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {audio.map((a, i) => (
                <div key={i} className="flex flex-col gap-2 rounded-lg border border-line bg-surface-1 p-3">
                  <MediaTile kind="audio" src={a.file} className="aspect-[2/1]" />
                  <span className="flex items-center justify-between t-caption text-text-muted"><span dir="ltr">{a.name}</span><DemoTag label={tc('demo')} /></span>
                </div>
              ))}
            </div>
          )}
        </Section>
      ) : null}

      {related.length ? (
        <Section className="py-8 md:py-12" labelledBy="related-title">
          <h2 id="related-title" className="mb-6 t-display-m">{t('detail.related', { kind: t(`kind.${m.kind}`) })}</h2>
          <Reveal className="grid gap-4 xs:grid-cols-2 lg:grid-cols-4">
            {related.map((r) => <ModelCard key={r.slug} model={r} perUnit={live?.table.modelBase[r.slug]?.perUnit} />)}
          </Reveal>
        </Section>
      ) : null}
    </>
  );
}
