'use client';
import { PRODUCT_AD_SAMPLE } from './product-ad-sample';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clapperboard, Download, Loader2, Pencil, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ReferenceUploader, type RefItem } from '@/components/studio/reference-uploader';
import { api, ApiClientError } from '@/lib/api/client';
import { useUi } from '@/lib/stores/ui';
import { cn } from '@/lib/utils';
import { SampleVideo } from '@/components/media/sample-media';

type Tier = 'standard' | 'pro';
type Aspect = '9:16' | '1:1' | '16:9';
interface Shot { n: number; title: string; framePrompt: string; motionPrompt: string; status: string; error?: string; removed?: boolean; frameUrl?: string; videoUrl?: string }
interface Ad {
  id: string; title: string; brief: string; status: string; tier: Tier; aspect: Aspect; quote: number; watermark: boolean; error: string | null;
  products: { assetId: string; url: string }[]; shots: Shot[]; music: { status: string }; outputs: { aspect: string; assetId: string; url: string }[]; createdAt: string;
}

/** Public sample (a real ad composed on VINOM from 7 Kling shots). */

const ERR_KEYS = new Set(['brand_not_allowed', 'not_a_product', 'prompt_blocked', 'ads_limit', 'price_changed', 'insufficient_credits', 'resolution_locked', 'director_unavailable', 'too_few_shots', 'rate_limited']);

export function ProductAd() {
  const t = useTranslations('apps.productAd');
  const qc = useQueryClient();
  const openModal = useUi((s) => s.openModal);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const list = useQuery({ queryKey: ['product-ads'], queryFn: () => api<{ items: Ad[]; quotes: { standard: number | null; pro: number | null } | null }>('/api/apps/product-ad') });
  const ad = useQuery({
    queryKey: ['product-ad', openId],
    enabled: !!openId,
    queryFn: () => api<{ ad: Ad }>(`/api/apps/product-ad/${openId}`).then((r) => r.ad),
    refetchInterval: (q) => (q.state.data && ['running', 'composing'].includes(q.state.data.status) ? 5000 : false),
  });

  const onError = React.useCallback((e: unknown) => {
    if (e instanceof ApiClientError) {
      if (e.code === 'insufficient_credits') openModal('topup', { needed: e.data?.needed, balance: e.data?.balance });
      if (e.code === 'resolution_locked' || e.code === 'model_locked') openModal('upgrade', { reason: e.code });
      if (e.code === 'coming_soon') return toast.message(e.message);
      // the director's own sentence (in the user's language) when it explains a refusal
      if (e.code === 'brand_not_allowed' || e.code === 'not_a_product') return toast.error(e.message || t(`errors.${e.code}`));
      return toast.error(ERR_KEYS.has(e.code) ? t(`errors.${e.code}`) : t('errors.generic'));
    }
    toast.error(t('errors.generic'));
  }, [openModal, t]);

  const current = ad.data ?? list.data?.items.find((a) => a.id === openId);
  React.useEffect(() => { if (ad.data && ['done', 'failed'].includes(ad.data.status)) qc.invalidateQueries({ queryKey: ['product-ads'] }); }, [ad.data, qc]);

  return (
    <div className="container-page py-6 md:py-10" data-testid="product-ad">
      <header className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2"><Badge variant="new">{t('badge')}</Badge><Clapperboard className="size-4 text-ember-ink" /></div>
          <h1 className="mt-2 t-display-l">{t('name')}</h1>
          <p className="mt-3 t-body-l text-text-muted">{t('tagline')}</p>
        </div>
        <figure className="mx-auto w-40 md:w-48">
          <div className="aspect-[9/16] w-full overflow-hidden rounded-lg border border-line">
            <SampleVideo {...PRODUCT_AD_SAMPLE} sizes="192px" priority alt={t('sample')} testId="product-ad-sample" />
          </div>
          <figcaption className="mt-1.5 text-center t-caption text-text-muted">{t('sample')}</figcaption>
        </figure>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label={current ? current.title : t('new')}>
          {current ? (
            <AdEditor ad={current} onChange={(a) => qc.setQueryData(['product-ad', a.id], a)} onError={onError} onNew={() => setOpenId(null)} />
          ) : (
            <NewAd quotes={list.data?.quotes ?? null} onError={onError} onCreated={(a) => { qc.setQueryData(['product-ad', a.id], a); setOpenId(a.id); qc.invalidateQueries({ queryKey: ['product-ads'] }); }} />
          )}
        </section>
        <aside aria-labelledby="my-ads">
          <h2 id="my-ads" className="mb-3 t-label text-text-muted">{t('myAds')}</h2>
          {list.data?.items.length ? (
            <ul className="flex flex-col gap-2" data-testid="product-ad-list">
              {list.data.items.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => setOpenId(a.id)} className={cn('flex w-full items-center gap-3 rounded-md border border-line bg-surface-1 p-2 text-start hover:bg-surface-2', openId === a.id && 'ring-1 ring-text/30')}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {a.products[0]?.url ? <img src={a.products[0].url} alt="" className="size-10 shrink-0 rounded-sm object-cover" /> : <span className="size-10 shrink-0 rounded-sm bg-surface-2" />}
                    <span className="min-w-0 flex-1"><span className="block truncate t-label">{a.title}</span><span className="t-caption text-text-muted">{t(`status.${a.status}`)}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="t-caption text-text-muted">{list.isLoading ? '…' : t('empty')}</p>}
          {current ? <Button variant="outline" className="mt-3 w-full" onClick={() => setOpenId(null)}>{t('new')}</Button> : null}
        </aside>
      </div>
    </div>
  );
}

function NewAd({ quotes, onCreated, onError }: { quotes: { standard: number | null; pro: number | null } | null; onCreated: (a: Ad) => void; onError: (e: unknown) => void }) {
  const t = useTranslations('apps.productAd');
  const [photos, setPhotos] = React.useState<RefItem[]>([]);
  const [brief, setBrief] = React.useState('');
  const [aspect, setAspect] = React.useState<Aspect>('9:16');
  const [tier, setTier] = React.useState<Tier>('standard');
  const [busy, setBusy] = React.useState(false);
  const locale = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'ar';
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api<{ ad: Ad }>('/api/apps/product-ad', { body: { assetIds: photos.map((p) => p.assetId ?? p.id), brief, aspect, tier, locale } });
      onCreated(r.ad);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-5 rounded-lg border border-line bg-surface-1 p-4 md:p-6" data-testid="product-ad-new">
      <div>
        <ReferenceUploader value={photos} onChange={setPhotos} max={5} label={t('photos')} />
        <p className="mt-1 t-caption text-text-muted">{t('photosHint')}</p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="t-label">{t('brief')}</span>
        <Textarea value={brief} onChange={(e) => setBrief(e.target.value.slice(0, 800))} placeholder={t('briefPlaceholder')} rows={2} data-testid="product-ad-brief" />
      </label>
      <fieldset>
        <legend className="t-label">{t('aspect')}</legend>
        <div className="mt-2 flex gap-2">
          {(['9:16', '1:1', '16:9'] as const).map((a) => (
            <button key={a} type="button" aria-pressed={aspect === a} onClick={() => setAspect(a)} className={cn('h-9 rounded-sm px-3 font-mono t-label', aspect === a ? 'bg-surface-3 ring-1 ring-text/30' : 'bg-surface-2 text-text-muted')}>{a}</button>
          ))}
        </div>
        <p className="mt-1 t-caption text-text-muted">{t('aspectNote')}</p>
      </fieldset>
      <fieldset>
        <legend className="t-label">{t('tier')}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(['standard', 'pro'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={tier === k} onClick={() => setTier(k)} data-testid={`product-ad-tier-${k}`}
              className={cn('flex flex-col items-start rounded-md border p-3 text-start', tier === k ? 'border-text/40 bg-surface-3' : 'border-line bg-surface-2')}>
              <span className="t-label">{t(k === 'standard' ? 'tierStandard' : 'tierPro')}</span>
              <span className="t-caption text-text-muted">{t(k === 'standard' ? 'tierStandardBody' : 'tierProBody')}</span>
              {quotes?.[k] != null ? <span className="mt-1 t-caption text-ember-ink">{t('about', { credits: quotes[k]! })}</span> : null}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <Button variant="primary" size="lg" disabled={!photos.length || busy} onClick={submit} data-testid="product-ad-plan">
          {busy ? <><Loader2 className="size-4 animate-spin" />{t('planning')}</> : t('plan')}
        </Button>
        <p className="mt-2 t-caption text-text-muted">{t('planNote')}</p>
      </div>
    </div>
  );
}

function AdEditor({ ad, onChange, onError, onNew }: { ad: Ad; onChange: (a: Ad) => void; onError: (e: unknown) => void; onNew: () => void }) {
  const t = useTranslations('apps.productAd');
  const [confirm, setConfirm] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const call = async (key: string, path: string, body: unknown, method = 'POST') => {
    setBusy(key);
    try {
      const r = await api<{ ad: Ad }>(path, { method, body });
      onChange(r.ad);
      return r.ad;
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'price_changed' && typeof e.data?.quote === 'number') onChange({ ...ad, quote: e.data.quote as number });
      onError(e);
      return null;
    } finally {
      setBusy(null);
    }
  };
  const draft = ad.status === 'draft';
  const patch = (body: unknown) => call('patch', `/api/apps/product-ad/${ad.id}`, body, 'PATCH');
  return (
    <div className="flex flex-col gap-4" data-testid="product-ad-editor">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="t-title">{ad.title}</h2>
          <p className="t-caption text-text-muted">{t(`status.${ad.status}`)} · {ad.aspect} · {t(ad.tier === 'pro' ? 'tierPro' : 'tierStandard')}</p>
        </div>
        {draft ? (
          <div className="flex gap-2">
            {(['standard', 'pro'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={ad.tier === k} disabled={!!busy} onClick={() => ad.tier !== k && patch({ tier: k })} className={cn('h-9 rounded-sm px-3 t-label', ad.tier === k ? 'bg-surface-3 ring-1 ring-text/30' : 'bg-surface-2 text-text-muted')}>
                {t(k === 'standard' ? 'tierStandard' : 'tierPro')}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {ad.status === 'done' && ad.outputs.length ? <Outputs ad={ad} /> : null}
      {ad.status === 'composing' ? <p className="flex items-center gap-2 rounded-md border border-line bg-surface-1 p-3 t-body"><Loader2 className="size-4 animate-spin" />{t('composing')}</p> : null}
      {ad.status === 'failed' && ad.error?.startsWith('compose:') ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface-1 p-3">
          <AlertCircle className="size-4 text-danger" /><span className="t-body">{t('status.failed')}</span>
          <Button size="sm" onClick={() => call('compose', `/api/apps/product-ad/${ad.id}/compose`, {})} disabled={!!busy}>{t('recompose')}</Button>
        </div>
      ) : null}

      <h3 className="t-label text-text-muted">{t('shots')}</h3>
      <ol className="grid gap-3 sm:grid-cols-2" data-testid="product-ad-shots">
        {ad.shots.map((s) => <ShotCard key={s.n} ad={ad} s={s} busy={busy} onPatch={patch} onShot={(action) => call(`shot-${s.n}`, `/api/apps/product-ad/${ad.id}/shots/${s.n}`, { action })} />)}
      </ol>
      {ad.status !== 'draft' ? <p className="t-caption text-text-muted">{t('music')}: {t(`shotStatus.${ad.music.status === 'running' ? 'video' : ad.music.status === 'done' ? 'done' : ad.music.status === 'failed' ? 'failed' : 'pending'}`)}</p> : null}

      {draft ? (
        <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-1/95 p-3 backdrop-blur" data-testid="product-ad-price">
          <div>
            <p className="t-label">{t('price')}: <span className="text-ember-ink">{ad.quote} ✦</span></p>
            <p className="max-w-md t-caption text-text-muted">{t('priceNote')}</p>
            {ad.watermark ? <p className="t-caption text-text-muted">{t('watermark')}</p> : null}
          </div>
          <Button variant="primary" size="lg" disabled={!!busy} onClick={() => setConfirm(true)} data-testid="product-ad-run">{t('run', { credits: ad.quote })}</Button>
        </div>
      ) : null}
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={t('confirmTitle')} description={t('confirmBody', { credits: ad.quote })} confirmLabel={t('confirm')} cancelLabel={t('cancel')} pending={busy === 'start'}
        onConfirm={async () => { const r = await call('start', `/api/apps/product-ad/${ad.id}/start`, { confirmQuote: ad.quote }); if (r) setConfirm(false); }} />
      <div><Button variant="ghost" size="sm" onClick={onNew}>{t('new')}</Button></div>
    </div>
  );
}

function ShotCard({ ad, s, busy, onPatch, onShot }: { ad: Ad; s: Shot; busy: string | null; onPatch: (b: unknown) => void; onShot: (a: 'retry' | 'remove') => void }) {
  const t = useTranslations('apps.productAd');
  const [editing, setEditing] = React.useState(false);
  const [frame, setFrame] = React.useState(s.framePrompt);
  const [motion, setMotion] = React.useState(s.motionPrompt);
  const draft = ad.status === 'draft';
  const portrait = ad.aspect === '9:16';
  return (
    <li className={cn('flex gap-3 rounded-md border border-line bg-surface-1 p-3', s.removed && 'opacity-50')} data-testid={`product-ad-shot-${s.n}`}>
      <div className={cn('relative shrink-0 overflow-hidden rounded-sm bg-surface-2', portrait ? 'h-28 w-16' : ad.aspect === '1:1' ? 'size-24' : 'h-20 w-32')}>
        {s.videoUrl && s.status === 'done' ? <video src={s.videoUrl} muted loop playsInline autoPlay preload="metadata" className="size-full object-cover" />
          // eslint-disable-next-line @next/next/no-img-element
          : s.frameUrl ? <img src={s.frameUrl} alt="" className="size-full object-cover" />
            : <span className="absolute inset-0 grid place-items-center font-mono t-caption text-text-muted">{s.n}</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="t-label">{t('shot', { n: s.n })} · {s.title}</p>
        {draft ? null : (
          <p className={cn('mt-0.5 flex items-center gap-1 t-caption', s.status === 'failed' ? 'text-danger' : s.status === 'done' ? 'text-success' : 'text-text-muted')}>
            {s.status === 'done' ? <CheckCircle2 className="size-3.5" /> : s.status === 'failed' ? <AlertCircle className="size-3.5" /> : <Loader2 className="size-3.5 animate-spin" />}
            {s.removed ? t('removed') : t(`shotStatus.${s.status}`)}
          </p>
        )}
        {editing ? (
          <div className="mt-2 flex flex-col gap-2">
            <label className="t-caption text-text-muted">{t('frame')}<Textarea value={frame} onChange={(e) => setFrame(e.target.value.slice(0, 1500))} rows={4} dir="ltr" /></label>
            <label className="t-caption text-text-muted">{t('motion')}<Textarea value={motion} onChange={(e) => setMotion(e.target.value.slice(0, 600))} rows={2} dir="ltr" /></label>
            <div className="flex gap-2">
              <Button size="sm" disabled={!!busy} onClick={() => { onPatch({ shots: [{ n: s.n, framePrompt: frame, motionPrompt: motion }] }); setEditing(false); }}>{t('save')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>{t('cancel')}</Button>
            </div>
          </div>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {draft && !editing ? (
            <>
              {!s.removed ? <Button size="sm" variant="subtle" onClick={() => setEditing(true)}><Pencil className="size-3.5" />{t('edit')}</Button> : null}
              <Button size="sm" variant="subtle" disabled={!!busy} onClick={() => onPatch({ shots: [{ n: s.n, removed: !s.removed }] })} data-testid={`product-ad-shot-${s.n}-remove`}>
                {s.removed ? <><Undo2 className="size-3.5" />{t('restore')}</> : <><Trash2 className="size-3.5" />{t('remove')}</>}
              </Button>
            </>
          ) : null}
          {!draft && s.status === 'failed' && !s.removed ? (
            <>
              <Button size="sm" disabled={!!busy} onClick={() => onShot('retry')} data-testid={`product-ad-shot-${s.n}-retry`}><RotateCcw className="size-3.5" />{t('retry')}</Button>
              <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => onShot('remove')}>{t('drop')}</Button>
            </>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function Outputs({ ad }: { ad: Ad }) {
  const t = useTranslations('apps.productAd');
  const [pick, setPick] = React.useState(ad.outputs.find((o) => o.aspect === ad.aspect)?.aspect ?? ad.outputs[0].aspect);
  const o = ad.outputs.find((x) => x.aspect === pick) ?? ad.outputs[0];
  return (
    <div className="rounded-lg border border-line bg-surface-1 p-3" data-testid="product-ad-output">
      <p className="mb-2 flex items-center gap-2 t-body"><CheckCircle2 className="size-4 text-success" />{t('done')}</p>
      <div className="mb-2 flex gap-2">
        {ad.outputs.map((x) => <button key={x.aspect} type="button" aria-pressed={pick === x.aspect} onClick={() => setPick(x.aspect)} className={cn('h-8 rounded-sm px-3 font-mono t-caption', pick === x.aspect ? 'bg-surface-3 ring-1 ring-text/30' : 'bg-surface-2 text-text-muted')}>{x.aspect}</button>)}
      </div>
      <video key={o.url} src={o.url} controls playsInline preload="metadata" className={cn('mx-auto max-h-[70vh] rounded-md bg-black', o.aspect === '9:16' ? 'aspect-[9/16]' : o.aspect === '1:1' ? 'aspect-square' : 'aspect-video w-full')} />
      <div className="mt-3 flex flex-wrap gap-2">
        {ad.outputs.map((x) => <a key={x.aspect} href={x.url} download className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 t-label hover:bg-surface-2"><Download className="size-4" />{t('download', { aspect: x.aspect })}</a>)}
        <Link href="/app/assets" className="inline-flex h-9 items-center rounded-md px-3 t-label text-ember-ink hover:underline">{t('openAssets')}</Link>
      </div>
    </div>
  );
}
