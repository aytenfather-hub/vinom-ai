'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { AlertTriangle, Lock, ArrowLeft, ArrowRight, Check, CheckCircle2, ImagePlus, Lightbulb, Loader2, ScanFace, ShieldCheck, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Checkbox, Progress } from '@/components/ui/controls';
import { Credits } from '@/components/ui/spark';
import { GenerateButton, type GenerateState } from '@/components/studio/generate-button';
import { ApiClientError } from '@/lib/api/client';
import { useMe } from '@/lib/api/hooks';
import { useCharacter, useCharacterLimit, useCharacterMutations, useHandleCheck, useServerQuote } from '@/lib/api/characters';
import { getPlan } from '@/config/plans';
import type { PlanId } from '@/lib/types';
import { useUi } from '@/lib/stores/ui';
import { sampleImages, hashStr } from '@/lib/samples';
import { cn, l10n } from '@/lib/utils';
import { isRealData } from '@/lib/env';
import { api } from '@/lib/api/client';
import type { Asset } from '@/lib/types';
import { fileToScaledDataUrl } from './parts';

type Check = 'checking' | 'ok' | 'lowres' | 'noface' | 'duplicate';
interface Shot { id: string; url: string; width: number; height: number; check: Check; fingerprint: number }
type Step = 'photos' | 'details' | 'review' | 'training';

/** Real accounts: a character is 3–10 of your own photos used as references (no training). Demo: 5–20 photos + a mock training job. */
const REAL = isRealData();
const MIN = REAL ? 3 : 5, MAX = REAL ? 10 : 20;
const blocking = (c: Check) => c === 'noface' || c === 'duplicate';

function useDebounced<T>(v: T, ms = 350) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

const toHandle = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);

export function CharacterWizard() {
  const t = useTranslations('characters');
  const locale = useLocale();
  const reduce = useReducedMotion();
  const router = useRouter();
  const openModal = useUi((s) => s.openModal);
  const { data: me } = useMe();
  const { create } = useCharacterMutations();
  const { data: lim } = useCharacterLimit();
  const nextName = lim?.nextPlan ? l10n(getPlan(lim.nextPlan as PlanId).name, locale) : '';
  const limitValues = (l: { limit?: unknown; nextPlan?: unknown; nextLimit?: unknown } | null | undefined) => ({
    limit: Number(l?.limit ?? 0),
    plan: l?.nextPlan ? l10n(getPlan(l.nextPlan as PlanId).name, locale) : '',
    next: Number(l?.nextLimit ?? 0),
  });

  const [step, setStep] = React.useState<Step>('photos');
  const [shots, setShots] = React.useState<Shot[]>([]);
  const [drag, setDrag] = React.useState(false);
  const [name, setName] = React.useState('');
  const [handle, setHandle] = React.useState('');
  const [handleTouched, setHandleTouched] = React.useState(false);
  const [description, setDescription] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [createdId, setCreatedId] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  // ---------------------------------------------------------------- photos
  const runCheck = React.useCallback((id: string) => {
    setTimeout(() => {
      setShots((list) => {
        const me = list.find((s) => s.id === id);
        if (!me) return list;
        const dup = list.some((s) => s.id !== id && s.fingerprint === me.fingerprint && list.indexOf(s) < list.indexOf(me));
        // real: size and duplicate checks only (no face detector is claimed); demo: a deterministic mock detector
        const small = me.width && Math.min(me.width, me.height) < 256;
        const check: Check = dup ? 'duplicate' : small ? 'noface' : !REAL && me.fingerprint % 13 === 0 ? 'noface' : Math.min(me.width, me.height) < 512 ? 'lowres' : 'ok';
        return list.map((s) => (s.id === id ? { ...s, check } : s));
      });
    }, 500 + Math.random() * 600);
  }, []);

  const addShots = React.useCallback((items: Omit<Shot, 'check' | 'id'>[]) => {
    setShots((list) => {
      const room = MAX - list.length;
      if (room <= 0) { toast.warning(t('photos.max', { n: MAX })); return list; }
      if (items.length > room) toast.warning(t('photos.max', { n: MAX }));
      const added = items.slice(0, room).map((it) => ({ ...it, id: `s_${Math.random().toString(36).slice(2, 9)}`, check: 'checking' as Check }));
      added.forEach((a) => runCheck(a.id));
      return [...list, ...added];
    });
  }, [runCheck, t]);

  const onFiles = async (files: FileList | File[]) => {
    const arr = [...files].filter((f) => /^image\/(png|jpe?g|webp)$/.test(f.type));
    if (arr.length < [...files].length) toast.error(t('photos.wrongType'));
    const out: Omit<Shot, 'check' | 'id'>[] = [];
    for (const f of arr) {
      if (f.size > 15 * 1024 * 1024) { toast.error(t('photos.tooLarge')); continue; }
      try {
        const r = await fileToScaledDataUrl(f, REAL ? 1536 : 768);
        out.push({ url: r.url, width: r.width, height: r.height, fingerprint: hashStr(`${f.name}:${f.size}:${f.lastModified}`) });
      } catch { toast.error(t('photos.readError')); }
    }
    if (out.length) addShots(out);
  };

  const addSamples = () => {
    const pool = sampleImages.filter((s) => s.ratio === '1:1' || s.ratio === '4:5' || s.ratio === '3:4');
    const used = new Set(shots.map((s) => s.url));
    const pick = pool.filter((p) => !used.has(p.file)).slice(0, 8);
    addShots(pick.map((p) => ({ url: p.file, width: Math.max(p.width, 1024), height: Math.max(p.height, 1024), fingerprint: hashStr(p.file) * 13 + 1 })));
  };

  const removeShot = (id: string) => setShots((l) => l.filter((s) => s.id !== id));
  const removeFlagged = () => setShots((l) => l.filter((s) => !blocking(s.check)));

  const checking = shots.some((s) => s.check === 'checking');
  const flagged = shots.filter((s) => blocking(s.check)).length;
  const good = shots.filter((s) => !blocking(s.check) && s.check !== 'checking').length;
  const photosOk = !checking && flagged === 0 && good >= MIN && good <= MAX;

  // ---------------------------------------------------------------- details
  const effHandle = handleTouched ? handle : toHandle(name);
  const debHandle = useDebounced(effHandle);
  const hc = useHandleCheck(debHandle);
  const handleState: 'idle' | 'checking' | 'ok' | 'bad' = !effHandle ? 'idle' : debHandle !== effHandle || hc.isFetching ? 'checking' : hc.data?.available ? 'ok' : hc.data ? 'bad' : 'checking';
  const detailsOk = name.trim().length >= 2 && handleState === 'ok';

  // ---------------------------------------------------------------- review / quote
  const quote = useServerQuote('characters.train', { images: Math.max(MIN, Math.min(MAX, good)) }, step === 'review' && !REAL);
  const [saving, setSaving] = React.useState(false);
  const balance = me?.wallet.balance ?? 0;
  let gState: GenerateState = 'ready';
  if (!me) gState = 'signin';
  else if (!quote.data) gState = 'invalid';
  else if (balance < quote.data.total) gState = 'insufficient';
  else if (create.isPending) gState = 'submitting';
  else if (!consent) gState = 'invalid';

  const submit = async () => {
    try {
      const picked = shots.filter((s) => !blocking(s.check));
      let body: Parameters<typeof create.mutateAsync>[0];
      if (REAL) {
        // the photos go to the user's own library first (bytes checked on the server), then the character points at them
        setSaving(true);
        const assetIds: string[] = [];
        for (const [i, s] of picked.entries()) {
          const r = await api<{ asset: Asset }>('/api/assets', { body: { name: `${effHandle}-${i + 1}.jpg`, kind: 'image', dataUrl: s.url, width: s.width, height: s.height } });
          assetIds.push(r.asset.id);
        }
        body = { name: name.trim(), handle: effHandle, description: description.trim(), assetIds, consent };
      } else {
        body = { name: name.trim(), handle: effHandle, description: description.trim(), images: picked.map((s) => s.url), consent };
      }
      const r = await create.mutateAsync(body);
      setCreatedId(r.character.id);
      setStep('training');
    } catch (e) {
      if (e instanceof ApiClientError) {
        if (e.code === 'insufficient_credits') openModal('topup', { needed: e.data?.needed, balance: e.data?.balance });
        else if (e.code === 'character_limit') openModal('upgrade', { reason: 'character_limit', values: limitValues(e.data) });
        else if (e.code === 'concurrency_limit') toast.warning(t('errors.concurrency'));
        else if (e.code === 'consent_required') toast.error(t('errors.consent'));
        else if (e.code.startsWith('handle_')) { toast.error(t('errors.handle')); setStep('details'); }
        else toast.error(t('errors.generic'));
      } else toast.error(t('errors.generic'));
    } finally {
      setSaving(false);
    }
  };

  const steps: Step[] = ['photos', 'details', 'review', 'training'];
  const idx = steps.indexOf(step);
  const dir = locale === 'ar' ? -1 : 1;

  return (
    <div className="container-page flex max-w-4xl flex-col gap-6 py-6 md:py-10">
      <div className="flex flex-col gap-3">
        <Link href="/app/characters" className="inline-flex w-fit items-center gap-1.5 t-label text-text-muted hover:text-text">
          <ArrowLeft className="size-4 rtl:-scale-x-100" />{t('back')}
        </Link>
        <h1 className="t-display-l">{t('wizard.title')}</h1>
        <ol className="grid grid-cols-4 gap-2" aria-label={t('wizard.progress')}>
          {steps.map((s, i) => (
            <li key={s} className="flex flex-col gap-1.5" aria-current={i === idx ? 'step' : undefined}>
              <span className={cn('h-1 rounded-full transition-colors', i <= idx ? 'bg-text' : 'bg-surface-3')} />
              <span className={cn('truncate t-caption', i === idx ? 'text-text' : 'text-text-muted')}>{t(`wizard.steps.${s}`)}</span>
            </li>
          ))}
        </ol>
      </div>

      {lim && lim.used >= lim.limit && step !== 'training' ? (
        <section className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface-1 p-6 text-center md:p-10" data-testid="character-limit-panel" role="status">
          <span className="grid size-12 place-items-center rounded-full bg-surface-3 text-text"><Lock className="size-5" /></span>
          <h2 className="t-display-m text-text">{lim.limit === 0 ? t('limit.paidTitle') : t('limit.fullTitle')}</h2>
          <p className="max-w-md t-body text-text-muted">
            {lim.nextPlan ? t(lim.limit === 0 ? 'limit.paidBody' : 'limit.fullBody', { plan: nextName, next: lim.nextLimit ?? 0 }) : t('limit.topBody')}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {lim.nextPlan ? <Button variant="primary" onClick={() => openModal('upgrade', { reason: 'character_limit', values: limitValues(lim) })}>{t('limit.upgrade', { plan: nextName })}</Button> : null}
            <Button variant="secondary" asChild><Link href="/app/characters">{t('back')}</Link></Button>
          </div>
        </section>
      ) : (
      <AnimatePresence mode="wait" initial={false}>
        <motion.section
          key={step}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: 16 * dir }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: -16 * dir }}
          transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex flex-col gap-5"
        >
          {step === 'photos' && (
            <>
              <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                <div className="flex flex-col gap-4">
                  <div
                    role="button"
                    tabIndex={0}
                    data-testid="char-dropzone"
                    onClick={() => fileRef.current?.click()}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click(); } }}
                    onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
                    className={cn('flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center transition-colors focus-visible:outline-2 focus-visible:outline-ultra', drag ? 'border-text bg-surface-2' : 'border-line bg-surface-1 hover:bg-surface-2')}
                  >
                    <Upload className="size-7 text-text-muted" />
                    <span className="t-label text-text">{t('photos.drop')}</span>
                    <span className="t-caption text-text-muted">{t('photos.dropHint', { min: MIN, max: MAX })}</span>
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { if (e.target.files) onFiles(e.target.files); e.target.value = ''; }} data-testid="char-file-input" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="t-label text-text" data-testid="char-photo-count">
                      {t('photos.count', { n: good, max: MAX })}
                      {checking ? <span className="ms-2 inline-flex items-center gap-1 t-caption text-text-muted"><Loader2 className="size-3 animate-spin motion-reduce:animate-none" />{t('photos.checking')}</span> : null}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {flagged > 0 ? <Button size="sm" variant="danger" onClick={removeFlagged}><Trash2 />{t('photos.removeFlagged', { n: flagged })}</Button> : null}
                      {REAL ? null : <Button size="sm" variant="outline" onClick={addSamples} disabled={shots.length >= MAX} data-testid="char-add-samples"><ImagePlus />{t('photos.samples')}</Button>}
                    </div>
                  </div>
                  {shots.length ? (
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                      {shots.map((s) => (
                        <li key={s.id} className={cn('group relative aspect-square overflow-hidden rounded-md border bg-surface-2', blocking(s.check) ? 'border-danger' : 'border-line')}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={s.url} alt="" className={cn('size-full object-cover', s.check === 'checking' && 'opacity-60')} />
                          <span className={cn('absolute inset-x-1 bottom-1 inline-flex items-center gap-1 truncate rounded-sm bg-scrim px-1.5 py-0.5 text-[11px] backdrop-blur-sm', s.check === 'ok' ? 'text-success' : s.check === 'lowres' ? 'text-warning' : s.check === 'checking' ? 'text-bone' : 'text-danger')}>
                            {s.check === 'checking' ? <Loader2 className="size-3 shrink-0 animate-spin motion-reduce:animate-none" /> : s.check === 'ok' ? <ScanFace className="size-3 shrink-0" /> : <AlertTriangle className="size-3 shrink-0" />}
                            <span className="truncate">{t(`photos.check.${s.check}`)}</span>
                          </span>
                          <button type="button" onClick={() => removeShot(s.id)} aria-label={t('photos.remove')} className="absolute end-1 top-1 grid size-8 place-items-center rounded-sm bg-scrim text-bone backdrop-blur-sm hover:bg-ink">
                            <X className="size-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <aside className="flex h-fit flex-col gap-3 rounded-lg border border-line bg-surface-1 p-4">
                  <span className="inline-flex items-center gap-2 t-label text-text"><Lightbulb className="size-4" />{t('tips.title')}</span>
                  <ul className="flex flex-col gap-2">
                    {(['angles', 'light', 'solo', 'variety', 'nofilters'] as const).map((k) => (
                      <li key={k} className="flex gap-2 t-caption text-text-muted"><Check className="mt-0.5 size-3.5 shrink-0 text-success" />{t(`tips.${k}`)}</li>
                    ))}
                  </ul>
                </aside>
              </div>
              <div className="flex justify-end">
                <Button variant="secondary" size="lg" disabled={!photosOk} onClick={() => setStep('details')} data-testid="char-next-details">
                  {t('next')}<ArrowRight className="rtl:-scale-x-100" />
                </Button>
              </div>
              {!photosOk && shots.length > 0 && !checking ? (
                <p className="text-end t-caption text-text-muted">{flagged ? t('photos.fixFlagged') : t('photos.needMore', { n: Math.max(0, MIN - good) })}</p>
              ) : null}
            </>
          )}

          {step === 'details' && (
            <div className="flex flex-col gap-5 rounded-lg border border-line bg-surface-1 p-4 md:p-6">
              <Field label={t('details.name')} htmlFor="char-name">
                <Input id="char-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('details.namePh')} data-testid="char-name" autoFocus />
              </Field>
              <Field
                label={t('details.handle')}
                htmlFor="char-handle"
                hint={t('details.handleHint')}
                error={handleState === 'bad' ? t(`details.handleErr.${hc.data?.reason ?? 'invalid'}`) : undefined}
              >
                <div className="relative" dir="ltr">
                  <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 font-mono text-text-muted">@</span>
                  <Input
                    id="char-handle"
                    value={effHandle}
                    onChange={(e) => { setHandleTouched(true); setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)); }}
                    className="ps-8 pe-10 font-mono"
                    aria-invalid={handleState === 'bad'}
                    data-testid="char-handle"
                  />
                  <span className="absolute end-3 top-1/2 -translate-y-1/2" aria-live="polite">
                    {handleState === 'checking' ? <Loader2 className="size-4 animate-spin text-text-muted motion-reduce:animate-none" aria-label={t('details.checking')} /> : handleState === 'ok' ? <CheckCircle2 className="size-4 text-success" aria-label={t('details.available')} data-testid="handle-ok" /> : handleState === 'bad' ? <AlertTriangle className="size-4 text-danger" aria-hidden /> : null}
                  </span>
                </div>
              </Field>
              <Field label={t('details.description')} htmlFor="char-desc" hint={t('details.descriptionHint')}>
                <Textarea id="char-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} placeholder={t('details.descriptionPh')} />
              </Field>
              <div className="flex justify-between gap-2">
                <Button variant="ghost" size="lg" onClick={() => setStep('photos')}><ArrowLeft className="rtl:-scale-x-100" />{t('prev')}</Button>
                <Button variant="secondary" size="lg" disabled={!detailsOk} onClick={() => setStep('review')} data-testid="char-next-review">{t('next')}<ArrowRight className="rtl:-scale-x-100" /></Button>
              </div>
            </div>
          )}

          {step === 'review' && (
            <div className="grid gap-4 md:grid-cols-[1fr_320px]">
              <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-4 md:p-6">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={shots.find((s) => !blocking(s.check))?.url} alt="" className="size-16 rounded-md object-cover" />
                  <div className="min-w-0">
                    <div className="truncate text-[17px] font-semibold text-text">{name}</div>
                    <div className="font-mono t-caption text-text-muted" dir="ltr">@{effHandle}</div>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-3 t-caption">
                  <div className="rounded-md bg-surface-2 p-3"><dt className="text-text-muted">{t('review.photos')}</dt><dd className="mt-1 font-mono text-[15px] text-text">{good}</dd></div>
                  <div className="rounded-md bg-surface-2 p-3"><dt className="text-text-muted">{t('review.time')}</dt><dd className="mt-1 text-[15px] text-text">{REAL ? t('review.timeNow') : t('review.timeValue')}</dd></div>
                </dl>
                <label className="flex cursor-pointer gap-3 rounded-md border border-line bg-surface-2 p-3" data-testid="char-consent-label">
                  <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" data-testid="char-consent" aria-describedby="consent-text" />
                  <span id="consent-text" className="flex flex-col gap-1">
                    <span className="inline-flex items-center gap-1.5 t-label text-text"><ShieldCheck className="size-4" />{t('consent.title')}</span>
                    <span className="t-caption text-text-muted">{t('consent.body')}</span>
                  </span>
                </label>
                <Button variant="ghost" className="w-fit" onClick={() => setStep('details')}><ArrowLeft className="rtl:-scale-x-100" />{t('prev')}</Button>
              </div>
              <div className="flex h-fit flex-col gap-3 rounded-lg border border-line bg-surface-1 p-4">
                <div className="flex items-center justify-between t-label">
                  <span className="text-text-muted">{t('review.cost')}</span>
                  {REAL ? <span className="text-success" data-testid="char-free">{t('review.free')}</span> : quote.data ? <Credits value={quote.data.total} className="text-ember-ink" /> : <Loader2 className="size-4 animate-spin text-text-muted motion-reduce:animate-none" />}
                </div>
                <div className="flex items-center justify-between t-caption text-text-muted">
                  <span>{t('review.balance')}</span>
                  <Credits value={balance} />
                </div>
                <p className="t-caption text-text-muted">{REAL ? t('review.realNote') : t('review.refundNote')}</p>
                {REAL ? (
                  <Button variant="primary" size="lg" disabled={!consent || saving || create.isPending || !me} onClick={submit} data-testid="char-train">
                    {saving || create.isPending ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Check />}{t('save')}
                  </Button>
                ) : <GenerateButton
                  quote={quote.data ?? null}
                  state={gState}
                  label={t('train')}
                  onGenerate={submit}
                  onGetCredits={() => openModal('topup', { needed: quote.data?.total, balance })}
                  disabledReason={!consent ? t('consent.required') : undefined}
                  testId="char-train"
                />}
                {!consent ? <p className="t-caption text-text-muted">{t('consent.required')}</p> : null}
              </div>
            </div>
          )}

          {step === 'training' && createdId && <TrainingProgress id={createdId} onDone={() => router.push(`/app/characters/${createdId}`)} />}
        </motion.section>
      </AnimatePresence>
      )}
    </div>
  );
}

export function TrainingProgress({ id, onDone, compact }: { id: string; onDone?: () => void; compact?: boolean }) {
  const t = useTranslations('characters');
  const { data } = useCharacter(id);
  const { retrain } = useCharacterMutations();
  const openModal = useUi((s) => s.openModal);
  const c = data?.character;
  const tr = data?.training;
  const status = c?.status ?? 'training';
  const phase = !tr || tr.status === 'queued' ? 'queued' : (tr.progress ?? 0) < 35 ? 'analyzing' : (tr.progress ?? 0) < 80 ? 'learning' : 'finishing';

  const doRetrain = async () => {
    try { await retrain.mutateAsync(id); } catch (e) {
      if (e instanceof ApiClientError && e.code === 'insufficient_credits') openModal('topup', { needed: e.data?.needed, balance: e.data?.balance });
      else toast.error(t('errors.generic'));
    }
  };

  return (
    <div className={cn('flex flex-col items-center gap-4 rounded-lg border border-line bg-surface-1 text-center', compact ? 'p-4' : 'p-6 md:p-10')} data-testid="char-training" data-status={status}>
      {status === 'ready' ? (
        <>
          <span className="grid size-14 place-items-center rounded-full bg-surface-3 text-success"><CheckCircle2 className="size-7" /></span>
          <h2 className="text-[20px] font-semibold text-text">{t('training.readyTitle', { name: c?.name ?? '' })}</h2>
          <p className="max-w-md t-body text-text-muted">{t('training.readyBody', { handle: c?.handle ?? '' })}</p>
          {tr ? <p className="t-caption text-text-muted">{t('training.charged')} <Credits value={tr.cost} className="text-ember-ink" /></p> : null}
          <div className="flex flex-wrap justify-center gap-2">
            {onDone ? <Button variant="secondary" onClick={onDone} data-testid="char-open">{t('training.open')}</Button> : null}
            <Button variant="outline" asChild><Link href={`/app/image?prompt=${encodeURIComponent(`@${c?.handle ?? ''} `)}`}><Sparkles />{t('useImage')}</Link></Button>
          </div>
        </>
      ) : status === 'failed' ? (
        <>
          <span className="grid size-14 place-items-center rounded-full bg-surface-3 text-danger"><AlertTriangle className="size-7" /></span>
          <h2 className="text-[20px] font-semibold text-text">{t('training.failedTitle')}</h2>
          <p className="max-w-md t-body text-text-muted">{tr?.refunded ? t('training.refunded', { n: tr.cost }) : t('training.failedBody')}</p>
          <Button variant="secondary" onClick={doRetrain} disabled={retrain.isPending} data-testid="char-retrain">{t('training.retry')}</Button>
        </>
      ) : (
        <>
          <span className="grid size-14 place-items-center rounded-full bg-surface-3 text-text"><ScanFace className="size-7 animate-pulse motion-reduce:animate-none" /></span>
          <h2 className="text-[20px] font-semibold text-text">{t('training.title')}</h2>
          <p className="t-body text-text-muted">{t(`training.phase.${phase}`)}</p>
          <div className="flex w-full max-w-md flex-col gap-2">
            <Progress value={tr?.progress ?? 0} />
            <div className="flex justify-between t-caption text-text-muted">
              <span className="font-mono" dir="ltr">{Math.round(tr?.progress ?? 0)}%</span>
              {tr?.etaSec ? <span>{t('training.eta', { s: tr.etaSec })}</span> : null}
            </div>
          </div>
          {tr ? <p className="t-caption text-text-muted">{t('training.reserved')} <Credits value={tr.cost} className="text-ember-ink" /></p> : null}
          <p className="t-caption text-text-muted">{t('training.leaveNote')}</p>
        </>
      )}
    </div>
  );
}
