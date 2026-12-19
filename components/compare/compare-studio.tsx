'use client';

import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { useCatalog, useFeature, modelHidden } from '@/lib/api/catalog';
import { useCreateGeneration, useGenerations, useMe } from '@/lib/api/hooks';
import { ApiClientError } from '@/lib/api/client';
import { quote } from '@/config/pricing';
import { models as allModels, type ModelDef } from '@/lib/catalog/models';
import { Credits } from '@/components/ui/spark';
import { PromptBox } from '@/components/studio/prompt-box';
import { ReferenceUploader, inputUrl, type RefItem } from '@/components/studio/reference-uploader';
import { PendingTile, FailedTile } from '@/components/studio/result-card';
import { allowedDurations } from '@/components/video/create-panel';
import { cn, l10n } from '@/lib/utils';

type Kind = 'image' | 'video';

/** Params for a typical run of one model: the lowest resolution ≥ 720p it offers (1K for images), ~5 s. */
export function compareParams(m: ModelDef, sound: boolean, aspect: string): Record<string, unknown> {
  if (m.kind === 'image') {
    const resolution = m.resolutions.includes('1K') ? '1K' : m.resolutions[0] ?? '1K';
    return { model: m.slug, resolution, aspectRatio: aspect, numImages: 1 };
  }
  const resolution = m.resolutions.includes('720p') ? '720p' : m.resolutions[0];
  const durs = allowedDurations(m, resolution);
  const duration = durs.reduce((a, b) => (Math.abs(b - 5) < Math.abs(a - 5) ? b : a), durs[0]);
  return { model: m.slug, duration, resolution, aspectRatio: aspect, sound: sound && m.capabilities.includes('sound') };
}

export function CompareStudio() {
  const on = useFeature('studio.compare');
  const t = useTranslations('studio.compare');
  const locale = useLocale();
  const catalog = useCatalog();
  const me = useMe();
  const create = useCreateGeneration();
  const [kind, setKind] = React.useState<Kind>('image');
  const [prompt, setPrompt] = React.useState('');
  const [refs, setRefs] = React.useState<RefItem[]>([]);
  const [sound, setSound] = React.useState(false);
  const [picked, setPicked] = React.useState<string[]>([]);
  const [runs, setRuns] = React.useState<{ model: string; id?: string; error?: string }[]>([]);
  const [msg, setMsg] = React.useState<string | null>(null);
  const gens = useGenerations({ limit: 30 });

  const available = allModels.filter((m) => m.kind === kind && !m.utility && !m.comingSoon && catalog.data?.models[m.slug]?.enabled === true && !modelHidden(catalog.data, m)
    && (kind === 'image' || (refs.length ? m.capabilities.includes('image-to-video') : m.capabilities.includes('text-to-video'))));
  const aspect = kind === 'image' ? '1:1' : '16:9';
  const ctx = { planId: me.data?.plan?.id ?? 'free', planMaxResolution: me.data?.plan?.maxResolution ?? '720p', planBoostIncluded: me.data?.plan?.boostSpeed ?? false } as const;
  const priceOf = (m: ModelDef) => { try { return quote(`${kind}.create`, compareParams(m, sound, aspect), ctx, catalog.data?.table).total; } catch { return null; } };
  const total = picked.reduce((s, slug) => s + (priceOf(allModels.find((m) => m.slug === slug)!) ?? 0), 0);

  if (!on) return <div className="mx-auto max-w-3xl p-6 t-body text-text-muted" data-testid="compare-soon">{t('soon')}</div>;

  const toggle = (slug: string) => setPicked((p) => (p.includes(slug) ? p.filter((s) => s !== slug) : p.length >= 4 ? p : [...p, slug]));
  const run = async () => {
    setMsg(null);
    if (picked.length < 2) return setMsg(t('needTwo'));
    if (!prompt.trim() && !refs.length) return setMsg(t('needPrompt'));
    const inputs = refs.slice(0, 1).map((r) => ({ kind: 'image' as const, url: inputUrl(r), label: kind === 'video' ? 'start' : 'reference' }));
    const next: typeof runs = picked.map((model) => ({ model }));
    setRuns(next);
    // one by one: each is its own priced, charged (and refunded on failure) generation; the plan's concurrency still applies
    for (let i = 0; i < picked.length; i++) {
      const m = allModels.find((x) => x.slug === picked[i])!;
      try {
        const g = await create.mutateAsync({ tool: `${kind}.create`, prompt, params: compareParams(m, sound, aspect), inputs });
        next[i] = { model: m.slug, id: g.id };
      } catch (e) {
        next[i] = { model: m.slug, error: e instanceof ApiClientError ? e.message : String(e) };
      }
      setRuns([...next]);
    }
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 p-4 md:p-6" data-testid="compare">
      <header>
        <h1 className="t-h2 text-text">{t('title')}</h1>
        <p className="t-body text-text-muted">{t('subtitle')}</p>
      </header>
      <div className="flex gap-2" role="radiogroup" aria-label={t('kind')}>
        {(['image', 'video'] as Kind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setPicked([]); setRuns([]); }} className={cn('rounded-md border px-3 py-1.5 t-label', kind === k ? 'border-text bg-surface-2 text-text' : 'border-line text-text-muted')}>{t(k)}</button>
        ))}
      </div>
      <PromptBox value={prompt} onChange={setPrompt} kind={kind} />
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-64"><ReferenceUploader value={refs} onChange={setRefs} max={1} kind="image" label={t('startImage')} compact /></div>
        {kind === 'video' && (
          <label className="flex items-center gap-2 t-label text-text"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />{t('sound')}</label>
        )}
      </div>
      <section>
        <h2 className="mb-2 t-label text-text">{t('pick')} ({picked.length}/4)</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {available.map((m) => {
            const sel = picked.includes(m.slug);
            const price = priceOf(m);
            return (
              <button key={m.slug} type="button" onClick={() => toggle(m.slug)} className={cn('flex items-center justify-between gap-2 rounded-md border p-2.5 text-start', sel ? 'border-text bg-surface-2' : 'border-line hover:bg-surface-2')} data-testid={`compare-option-${m.slug}`}>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 t-label text-text">{m.name}{sel && <Check className="size-4" />}</span>
                  <span className="line-clamp-1 t-caption text-text-muted">{l10n(m.description, locale)}</span>
                </span>
                {price !== null && <Credits value={price} className="shrink-0 text-[12px] text-ember-ink" />}
              </button>
            );
          })}
        </div>
      </section>
      <div className="flex items-center gap-3">
        <button type="button" onClick={run} disabled={create.isPending} className="rounded-md bg-ultra px-4 py-2 t-label text-white disabled:opacity-60" data-testid="compare-run">
          {create.isPending ? t('running') : t('run')}
        </button>
        <span className="t-caption text-text-muted">{t('total')}: <Credits value={total} className="text-ember-ink" /></span>
        {msg && <span className="t-caption text-danger">{msg}</span>}
      </div>
      {runs.length > 0 && (
        <div className={cn('grid gap-3', runs.length > 2 ? 'lg:grid-cols-4 sm:grid-cols-2' : 'sm:grid-cols-2')} data-testid="compare-results">
          {runs.map((r) => {
            const m = allModels.find((x) => x.slug === r.model);
            const g = r.id ? gens.data?.items.find((x) => x.id === r.id) : undefined;
            const out = g?.outputs?.[0];
            const ratio = kind === 'image' ? '1:1' : '16:9';
            return (
              <figure key={r.model} className="flex flex-col gap-2">
                <figcaption className="flex items-center justify-between t-label text-text">{m?.name}{g ? <Credits value={g.cost} className="text-[12px] text-ember-ink" /> : null}</figcaption>
                {r.error ? <p className="rounded-md border border-line p-3 t-caption text-danger">{r.error}</p>
                  : !g ? <div className="aspect-square animate-pulse rounded-md bg-surface-2" />
                  : g.status === 'failed' || g.status === 'canceled' ? <FailedTile g={g} ratio={ratio} />
                  : g.status !== 'succeeded' || !out ? <PendingTile g={g} ratio={ratio} />
                  : out.kind === 'video' ? <video src={out.url} controls playsInline className="w-full rounded-md bg-black" />
                  // eslint-disable-next-line @next/next/no-img-element
                  : <img src={out.url} alt={g.prompt} className="w-full rounded-md" />}
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );
}
