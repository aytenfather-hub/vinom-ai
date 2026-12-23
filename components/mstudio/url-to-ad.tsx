'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { Check, FolderPlus, Globe, Link2, Loader2, Plus, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DemoTag } from '@/components/ui/badge';
import { Progress } from '@/components/ui/controls';
import { OptionChips, AspectRatioPicker } from '@/components/studio/pickers';
import { GenerateButton, type GenerateState } from '@/components/studio/generate-button';
import { HistoryList } from '@/components/studio/results-panel';
import { videoActions } from '@/components/studio/result-card';
import { ApiClientError } from '@/lib/api/client';
import { useCreateGeneration, useGenerations, useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { cn } from '@/lib/utils';
import type { Quote } from '@/config/pricing';
import { promoWas, useCreateMProject, usePromo, useScrape, useServerQuoteSum } from './api';
import { adTypeIcon, useComposePrompt } from './editor';
import { AD_TYPES, ASPECTS, DURATIONS, REAL_ADS, defaultBrief, adParams, type AdBrief, type AdType, type ScrapedProduct } from './types';

const STEPS = ['open', 'details', 'images', 'benefits'] as const;

export function UrlToAd() {
  const t = useTranslations('mstudio');
  const router = useRouter();
  const scrape = useScrape();
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const create = useCreateGeneration();
  const createProject = useCreateMProject();
  const compose = useComposePrompt();
  const promo = usePromo();
  const [url, setUrl] = React.useState('');
  const [step, setStep] = React.useState(0);
  const [product, setProduct] = React.useState<ScrapedProduct | null>(null);
  const [cover, setCover] = React.useState(0);
  const [variants, setVariants] = React.useState<AdType[]>(['ugc', 'hyper-motion', 'commercial']);
  const [aspect, setAspect] = React.useState('9:16');
  const [duration, setDuration] = React.useState(10);
  const [created, setCreated] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [newBenefit, setNewBenefit] = React.useState('');

  React.useEffect(() => {
    if (!scrape.isPending) return;
    setStep(0);
    const iv = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 480);
    return () => clearInterval(iv);
  }, [scrape.isPending]);

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!url.trim()) return;
    setProduct(null); setCreated([]);
    try {
      const p = await scrape.mutateAsync(url.trim());
      setStep(STEPS.length);
      setProduct(p); setCover(0);
    } catch (err) {
      toast.error(err instanceof ApiClientError && err.code === 'invalid_url' ? t('url.invalid') : t('errors.generic'));
    }
  };

  const briefFor = (adType: AdType): AdBrief => ({
    ...defaultBrief(), adType, aspectRatio: aspect, duration, productName: product?.name ?? '',
    description: product ? `${product.name} — ${product.price} ${product.currency}. ${product.benefits.join(' · ')}` : '',
    productImage: product?.assetIds?.[cover] ? `asset:${product.assetIds[cover]}` : (product?.images[cover] ?? null), hook: 'claim',
  });
  const paramList = variants.map((v) => adParams(briefFor(v)));
  const sum = useServerQuoteSum('mstudio.ad', product ? paramList : []);
  const quote: Quote | null = product && variants.length && !sum.loading && !sum.error ? { tool: 'mstudio.ad', total: sum.total, providerUsd: 0, lines: [{ key: 'outputs', value: `×${variants.length}` }] } : null;
  let state: GenerateState = 'ready';
  if (sum.error instanceof ApiClientError && (sum.error.code === 'resolution_locked' || sum.error.code === 'model_locked')) state = 'locked';
  else if (!quote || !product?.name.trim()) state = 'invalid';
  else if (me && me.wallet.balance < quote.total) state = 'insufficient';
  else if (submitting) state = 'submitting';

  const generate = async () => {
    if (!product) return;
    setSubmitting(true);
    const ids: string[] = [];
    for (const v of variants) {
      const b = briefFor(v);
      try {
        const g = await create.mutateAsync({ tool: 'mstudio.ad', prompt: compose(b), params: adParams(b), inputs: b.productImage ? [{ kind: 'image', url: b.productImage, label: 'product' }] : undefined });
        ids.push(g.id);
      } catch (e) {
        if (e instanceof ApiClientError && e.code === 'concurrency_limit') toast.warning(t('url.concurrency', { n: ids.length }));
        else if (!(e instanceof ApiClientError && (e.code === 'insufficient_credits' || e.code === 'resolution_locked' || e.code === 'model_locked'))) toast.error(t('errors.generic'));
        break;
      }
    }
    setSubmitting(false);
    if (ids.length) { setCreated((c) => [...ids, ...c]); toast.success(t('url.started', { n: ids.length })); }
  };

  const toProject = async () => {
    if (!product) return;
    try {
      const p = await createProject.mutateAsync({ name: product.name, brief: briefFor(variants[0] ?? 'ugc') });
      router.push(`/app/marketing/projects/${p.id}`);
    } catch { toast.error(t('errors.generic')); }
  };

  const gens = useGenerations({ toolPrefix: 'mstudio', limit: 40 });
  const mine = (gens.data?.items ?? []).filter((g) => created.includes(g.id));
  const setP = (patch: Partial<ScrapedProduct>) => setProduct((p) => (p ? { ...p, ...patch } : p));

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6 px-3 py-6 sm:px-6 lg:py-8">
      <header>
        <h1 className="t-display-l">{t('nav.urlToAd')}</h1>
        <p className="mt-2 max-w-2xl t-body-l text-text-muted">{t('url.body')}</p>
      </header>

      <form onSubmit={run} className="flex flex-col gap-2 rounded-lg border border-line bg-surface-1 p-3 sm:flex-row sm:p-4" data-testid="url-form">
        <div className="relative min-w-0 flex-1">
          <Link2 className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t('url.placeholder')} aria-label={t('url.label')} className="h-12 ps-9" dir="ltr" inputMode="url" data-testid="url-input" />
        </div>
        <Button type="submit" size="lg" disabled={!url.trim() || scrape.isPending} data-testid="url-fetch">
          {scrape.isPending ? <Loader2 className="animate-spin" /> : <Globe />}{t('url.fetch')}
        </Button>
      </form>

      <AnimatePresence mode="wait">
        {scrape.isPending && (
          <motion.ol key="steps" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-2 rounded-lg border border-line bg-surface-1 p-4" data-testid="scrape-progress" aria-live="polite">
            <Progress value={((step + 1) / (STEPS.length + 1)) * 100} className="mb-3" />
            {STEPS.map((s, i) => (
              <li key={s} className={cn('flex items-center gap-2 t-body', i <= step ? 'text-text' : 'text-text-muted')}>
                {i < step ? <Check className="size-4 text-success" /> : i === step ? <Loader2 className="size-4 animate-spin" /> : <span className="size-4" />}
                {t(`url.steps.${s}`)}
              </li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>

      {product && (
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]" data-testid="product-card">
          <div className="space-y-4 rounded-lg border border-line bg-surface-1 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold">{t('url.product')}</h2>
              <div className="flex items-center gap-2"><span className="truncate t-caption text-text-muted" dir="ltr">{product.host}</span>{REAL_ADS ? null : <DemoTag label={t('demo')} />}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {product.images.map((src, i) => (
                <button key={src + i} type="button" onClick={() => setCover(i)} aria-pressed={cover === i} aria-label={t('url.useImage', { n: i + 1 })}
                  className={cn('relative aspect-square overflow-hidden rounded-md ring-offset-2 ring-offset-surface-1', cover === i && 'ring-2 ring-text')}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-full object-cover" />
                  {cover === i && <span className="absolute start-1.5 top-1.5 rounded-[6px] bg-scrim px-1.5 py-0.5 text-[10px] font-semibold text-bone">{t('url.cover')}</span>}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <label className="block"><span className="mb-1 block t-label text-text-muted">{t('url.name')}</span>
                <Input value={product.name} onChange={(e) => setP({ name: e.target.value.slice(0, 120) })} data-testid="product-name-edit" /></label>
              <label className="block"><span className="mb-1 block t-label text-text-muted">{t('url.price')}</span>
                <div className="flex items-center gap-1.5"><Input value={product.price} onChange={(e) => setP({ price: e.target.value.slice(0, 12) })} dir="ltr" className="font-mono" /><span className="t-caption text-text-muted">{product.currency}</span></div></label>
            </div>
            <div>
              <span className="mb-1.5 block t-label text-text-muted">{t('url.benefits')}</span>
              <ul className="space-y-1.5">
                {product.benefits.map((b, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Input value={b} onChange={(e) => setP({ benefits: product.benefits.map((x, k) => (k === i ? e.target.value.slice(0, 120) : x)) })} aria-label={t('url.benefitN', { n: i + 1 })} />
                    <Button variant="ghost" size="icon" onClick={() => setP({ benefits: product.benefits.filter((_, k) => k !== i) })} aria-label={t('url.removeBenefit')}><X /></Button>
                  </li>
                ))}
              </ul>
              {product.benefits.length < 6 && (
                <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newBenefit.trim()) { setP({ benefits: [...product.benefits, newBenefit.trim()] }); setNewBenefit(''); } }}>
                  <Input value={newBenefit} onChange={(e) => setNewBenefit(e.target.value.slice(0, 120))} placeholder={t('url.addBenefitPh')} aria-label={t('url.addBenefit')} />
                  <Button type="submit" variant="secondary" disabled={!newBenefit.trim()}><Plus />{t('url.addBenefit')}</Button>
                </form>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-line bg-surface-1 p-4">
            <h2 className="text-[18px] font-semibold">{t('url.variants')}</h2>
            <div role="group" aria-label={t('url.variants')} className="flex flex-wrap gap-2">
              {AD_TYPES.map((a) => {
                const on = variants.includes(a);
                return (
                  <button key={a} type="button" aria-pressed={on} onClick={() => setVariants((v) => (on ? v.filter((x) => x !== a) : [...v, a]))} data-testid={`variant-${a}`}
                    className={cn('inline-flex h-10 items-center gap-1.5 rounded-sm border px-3 t-label [&_svg]:size-4', on ? 'border-text/40 bg-surface-3 text-text' : 'border-line text-text-muted hover:bg-surface-2')}>
                    {on ? <Check /> : adTypeIcon[a]}{t(`adTypes.${a}`)}
                  </button>
                );
              })}
            </div>
            <div><div className="mb-1.5 t-label text-text-muted">{t('editor.aspect')}</div><AspectRatioPicker value={aspect} onChange={setAspect} options={[...ASPECTS]} /></div>
            <div><div className="mb-1.5 t-label text-text-muted">{t('editor.duration')}</div><OptionChips value={duration} onChange={setDuration} options={DURATIONS.filter((d) => d <= 15)} ariaLabel={t('editor.duration')} format={(v) => `${v}s`} /></div>
            <p className="t-caption text-text-muted">{t('url.costNote', { n: variants.length })}</p>
            <GenerateButton quote={quote} state={state} onGenerate={generate} label={t('url.generate', { n: variants.length })}
              strikeCost={state === 'ready' ? promoWas(quote?.total, promo.data) : null}
              onGetCredits={() => openModal('topup', { needed: quote?.total, balance: me?.wallet.balance })} onUpgrade={() => openModal('upgrade', { reason: sum.error instanceof ApiClientError && sum.error.code === 'model_locked' ? 'model_locked' : 'resolution_locked' })} testId="url-generate" />
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={toProject} disabled={REAL_ADS || createProject.isPending} title={REAL_ADS ? t('soonProjects') : undefined}><FolderPlus />{t('editor.openAsProject')}</Button>
              <Button variant="ghost" size="icon" onClick={() => { setProduct(null); setCreated([]); }} aria-label={t('url.startOver')}><RotateCcw /></Button>
            </div>
          </div>
        </motion.section>
      )}

      {mine.length > 0 && (
        <section aria-labelledby="url-results">
          <h2 id="url-results" className="mb-3 text-[18px] font-semibold">{t('url.results')}</h2>
          <HistoryList items={mine} view="grid" zoom={3} actions={videoActions} />
        </section>
      )}
    </div>
  );
}
