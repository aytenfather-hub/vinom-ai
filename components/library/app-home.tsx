'use client';
import { TRIAL_CREDITS } from '@/config/plans';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { AlertTriangle, ArrowRight, Clock, FolderOpen, Image as ImageIcon, Layers, Music, Video } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/card';
import { PillTabs } from '@/components/ui/tabs';
import { Icon } from '@/components/ui/icon';
import { Credits } from '@/components/ui/spark';
import { GenArt } from '@/components/media/gen-art';
import { ToolCardMedia } from '@/components/marketing/tool-card-media';
import { MediaTile } from '@/components/media/media-tile';
import { FailedTile, PendingTile, genCaption } from '@/components/studio/result-card';
import { useExplore, useGenerations, useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { tools } from '@/lib/catalog/tools';
import { notReady } from '@/config/availability';
import { toolFromCost } from '@/lib/catalog/tool-prices';
import { useCatalog } from '@/lib/api/catalog';
import { catalogOpen } from '@/lib/api/catalog-prices';
import { cn, fmtRelative, l10n } from '@/lib/utils';
import { fadeUp, stagger } from '@/lib/motion';
import type { Generation } from '@/lib/types';
import { ExploreMasonry, MasonrySkeleton } from './explore-masonry';
import { SectionHead } from './page-header';
import { NextStepStrip } from './next-step';
import { ForYou } from './for-you';

import { useSessionState } from '@/lib/use-session-state';
import { usePaymentsLive } from '@/lib/use-payments';
import { PaymentsClosedNote } from '@/components/credits/closed-note';
type QuickKind = 'image' | 'video' | 'audio';
const quickHref: Record<QuickKind, string> = { image: '/app/image', video: '/app/video', audio: '/app/audio?tab=tts' };

export function AppHome({ name, period }: { name: string; period: 'morning' | 'afternoon' | 'evening' }) {
  const t = useTranslations('app');
  return (
    <div className="container-page space-y-12 py-8 md:py-10" data-testid="app-home">
      <motion.section variants={stagger(0.06)} initial="hidden" animate="show" aria-labelledby="home-greeting">
        <motion.h1 variants={fadeUp} id="home-greeting" className="t-display-l text-text">{t(`greeting.${period}`, { name })}</motion.h1>
        <motion.p variants={fadeUp} className="mt-2 t-body-l text-text-muted">{t('subtitle')}</motion.p>
        <motion.div variants={fadeUp}><QuickCreate /></motion.div>
        <LowCreditBanner />
        <motion.nav variants={fadeUp} className="mt-4 flex flex-wrap gap-2" aria-label={t('quick.label')}>
          <ShortcutLink href="/app/assets" icon={<FolderOpen />} label={t('shortcuts.assets')} />
          <ShortcutLink href="/app/projects" icon={<Layers />} label={t('shortcuts.projects')} />
          <ShortcutLink href="/app/history" icon={<Clock />} label={t('shortcuts.history')} />
        </motion.nav>
        <NextStepStrip />
      </motion.section>
      <ForYou />
      <FeaturedTools />
      <ContinueRow />
      <Trending />
      <WhatsNew />
    </div>
  );
}

function ShortcutLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-3 t-label text-text-muted transition-colors hover:bg-surface-2 hover:text-text [&_svg]:size-4">
      {icon}{label}
    </Link>
  );
}

function QuickCreate() {
  const t = useTranslations('app');
  const router = useRouter();
  const [kind, setKind] = useSessionState<QuickKind>('kind', 'image');
  const [prompt, setPrompt] = React.useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const base = quickHref[kind];
    const p = prompt.trim();
    router.push(p ? `${base}${base.includes('?') ? '&' : '?'}prompt=${encodeURIComponent(p)}` : base);
  };
  return (
    <form onSubmit={submit} className="mt-6 rounded-lg border border-line bg-surface-1 p-2 md:p-3" data-testid="quick-create" aria-label={t('quick.label')}>
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <PillTabs value={kind} onChange={setKind} className="md:w-auto md:shrink-0" layoutId="quick-kind"
          items={[
            { value: 'image', label: t('quick.kinds.image'), icon: <ImageIcon /> },
            { value: 'video', label: t('quick.kinds.video'), icon: <Video /> },
            { value: 'audio', label: t('quick.kinds.audio'), icon: <Music /> },
          ]} />
        <label className="sr-only" htmlFor="quick-prompt">{t('quick.prompt')}</label>
        <input id="quick-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t(`quick.placeholder.${kind}`)} maxLength={2000}
          className="h-12 min-w-0 flex-1 rounded-md bg-surface-2 px-4 t-body text-text outline-none placeholder:text-text-muted focus-visible:ring-2 focus-visible:ring-ultra md:bg-transparent" data-testid="quick-prompt" />
        <Button type="submit" variant="primary" size="lg" className="shrink-0" data-testid="quick-submit">
          {t('quick.create')}<ArrowRight className="rtl:-scale-x-100" />
        </Button>
      </div>
      <p className="px-2 pt-2 t-caption text-text-muted">{t('quick.hint')}</p>
    </form>
  );
}

function LowCreditBanner() {
  const canPay = usePaymentsLive();
  const t = useTranslations('app');
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  if (!me) return null;
  // during the free trial the whole balance starts under the usual threshold: warn only when a fifth of it is left
  const trialRuns = (me.wallet.trialBalance ?? 0) > 0;
  const threshold = trialRuns ? Math.min(me.preferences.lowCreditThreshold ?? 50, Math.ceil(TRIAL_CREDITS / 5)) : me.preferences.lowCreditThreshold ?? 50;
  if (me.wallet.balance >= threshold) return null;
  return (
    <div role="status" className="mt-4 flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-4 sm:flex-row sm:items-center" data-testid="low-credit-banner">
      <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="t-label text-text">{t('lowCredits.title', { n: me.wallet.balance })}</p>
        {canPay ? <p className="t-caption text-text-muted">{t('lowCredits.body')}</p> : <PaymentsClosedNote />}
      </div>
      {canPay ? (
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => openModal('upgrade', { reason: 'low_credits' })}>{t('lowCredits.upgrade')}</Button>
          <Button variant="bone" size="sm" onClick={() => openModal('topup')} data-testid="low-credit-topup">{t('lowCredits.topup')}</Button>
        </div>
      ) : null}
    </div>
  );
}

function FeaturedTools() {
  const t = useTranslations('app');
  const locale = useLocale();
  const cat = useCatalog();
  const flags = cat.data?.flags;
  const featured = React.useMemo(() => {
    const ready = tools.filter((x) => !notReady(x.slug, flags));
    const tagged = ready.filter((x) => x.tags?.includes('popular') || x.tags?.includes('new'));
    return [...tagged, ...ready.filter((x) => !tagged.includes(x))].slice(0, 10);
  }, [flags]);
  return (
    <section aria-labelledby="home-tools">
      <SectionHead id="home-tools" title={t('featured.title')} action={<Button asChild variant="ghost" size="sm"><Link href="/tools">{t('featured.all')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>} />
      <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" data-testid="featured-tools">
        {featured.map((tool) => (
          <Link key={tool.slug} href={tool.href} className="group w-[200px] shrink-0 snap-start overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors hover:border-text-muted md:w-[220px]">
            <div className="relative aspect-[16/10] overflow-hidden">
              <ToolCardMedia slug={tool.slug} seed={tool.seed} alt={l10n(tool.name, locale)} />
              <div className="relative flex items-start justify-between p-3">
                <span className="grid size-9 place-items-center rounded-md bg-scrim text-bone backdrop-blur-sm"><Icon name={tool.icon} className="size-4" /></span>
                {tool.tags?.[0] ? <Badge variant={tool.tags[0] === 'new' ? 'new' : tool.tags[0] === 'pro' ? 'pro' : 'neutral'}>{t(`tags.${tool.tags[0]}`)}</Badge> : null}
              </div>
            </div>
            <div className="p-3">
              <p className="truncate t-label text-text">{l10n(tool.name, locale)}</p>
              <p className="mt-0.5 line-clamp-2 min-h-[2.6em] t-caption text-text-muted">{l10n(tool.description, locale)}</p>
              <p className="mt-2 flex items-center gap-1.5 t-caption text-text-muted">{t('featured.from')} <Credits value={cat.data ? toolFromCost(tool.slug, cat.data.table, catalogOpen(cat.data)) : tool.fromCost} className="text-ember-ink" /></p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

function ratioOf(g: Generation) {
  const r = (g.params as Record<string, unknown>).aspectRatio;
  return typeof r === 'string' && r !== 'auto' ? r : '1:1';
}

function ContinueRow() {
  const t = useTranslations('app');
  const locale = useLocale();
  const q = useGenerations({ limit: 10 });
  const items = q.data?.items ?? [];
  return (
    <section aria-labelledby="home-continue">
      <SectionHead id="home-continue" title={t('continue.title')} action={<Button asChild variant="ghost" size="sm"><Link href="/app/history">{t('continue.all')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>} />
      {q.isLoading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="aspect-square w-[180px] shrink-0" />)}</div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line p-6">
          <p className="t-body text-text-muted">{t('continue.empty')}</p>
          <Button asChild variant="secondary"><Link href="/app/image">{t('continue.start')}</Link></Button>
        </div>
      ) : (
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" data-testid="continue-row">
          {items.map((g) => {
            const o = g.outputs[0];
            const pending = g.status === 'queued' || g.status === 'running';
            const tile = pending ? <PendingTile g={g} ratio="1:1" /> : g.status !== 'succeeded' || !o ? <FailedTile g={g} ratio="1:1" /> : (
              <div className="aspect-square overflow-hidden rounded-md">
                <MediaTile kind={o.kind} src={o.url} poster={o.thumbUrl} className="size-full" alt={g.prompt} />
              </div>
            );
            return (
              <figure key={g.id} className="w-[180px] shrink-0 snap-start md:w-[200px]" data-testid="continue-item">
                {pending ? tile : <Link href={`/app/history?open=${g.id}`} aria-label={t('continue.open')} className="block">{tile}</Link>}
                <figcaption className="mt-1.5 space-y-0.5">
                  <p className="[unicode-bidi:plaintext] rtl:text-right truncate t-caption text-text">{g.prompt || genCaption(g)}</p>
                  <p className={cn('truncate t-caption text-text-muted')}>{genCaption(g)} · {fmtRelative(g.createdAt, locale)}</p>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Trending() {
  const t = useTranslations('app');
  const q = useExplore({ sort: 'top', limit: 12 });
  return (
    <section aria-labelledby="home-trending">
      <SectionHead id="home-trending" title={t('trending.title')} action={<Button asChild variant="ghost" size="sm"><Link href="/explore">{t('trending.all')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>} />
      {q.isLoading ? <MasonrySkeleton /> : <ExploreMasonry items={q.data?.items ?? []} testId="trending" />}
    </section>
  );
}

function WhatsNew() {
  const t = useTranslations('app');
  const keys = ['motion', 'voices', 'ads'] as const;
  return (
    <section aria-labelledby="home-new" className="pb-6">
      <SectionHead id="home-new" title={t('whatsNew.title')} action={<Button asChild variant="ghost" size="sm"><Link href="/changelog">{t('whatsNew.all')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>} />
      <ul className="grid gap-3 md:grid-cols-3">
        {keys.map((k) => (
          <li key={k}>
            <Link href="/changelog" className="flex h-full gap-4 rounded-lg border border-line bg-surface-1 p-4 transition-colors hover:bg-surface-2">
              <GenArt seed={`changelog-${k}`} className="size-16 shrink-0" />
              <span className="min-w-0">
                <span className="block t-caption text-text-muted">{t(`whatsNew.items.${k}.date`)}</span>
                <span className="mt-0.5 block t-label text-text">{t(`whatsNew.items.${k}.title`)}</span>
                <span className="mt-1 block t-caption text-text-muted">{t(`whatsNew.items.${k}.body`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
