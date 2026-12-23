'use client';
import { isRealData } from '@/lib/env';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Plus, Images, ShieldCheck, Lock } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useCharacterLimit, useCharacters } from '@/lib/api/characters';
import { useUi } from '@/lib/stores/ui';
import { getPlan } from '@/config/plans';
import type { PlanId } from '@/lib/types';
import { Skeleton } from '@/components/ui/card';
import { DemoTag } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Progress } from '@/components/ui/controls';
import { characterTrainCost } from '@/lib/catalog/tool-prices';
import { useDisplayTable } from '@/lib/api/catalog-prices';
import { CharacterStatus } from './parts';
import { l10n } from '@/lib/utils';

export function CharactersGrid() {
  const table = useDisplayTable();
  const t = useTranslations('characters');
  const { data, isLoading, isError, refetch } = useCharacters();
  const { data: lim } = useCharacterLimit();
  const locale = useLocale();
  const openModal = useUi((st) => st.openModal);
  /** the plan's limit is reached: the create card offers the plan that saves more instead (saved ones stay) */
  const full = !!lim && lim.used >= lim.limit;
  const nextName = lim?.nextPlan ? l10n(getPlan(lim.nextPlan as PlanId).name, locale) : '';
  const upgrade = () => openModal('upgrade', { reason: 'character_limit', values: { limit: lim?.limit ?? 0, plan: nextName, next: lim?.nextLimit ?? 0 } });

  return (
    <div className="container-page flex flex-col gap-6 py-8 md:py-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="t-display-l">{t('title')}</h1>
          <p className="max-w-2xl t-body text-text-muted">{t(isRealData() ? 'subtitleReal' : 'subtitle')}</p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          {lim && lim.limit > 0 ? (
            <span className="rounded-pill border border-line bg-surface-1 px-3 py-1 t-caption text-text" data-testid="character-limit">
              {t('limit.count', { used: lim.used, limit: lim.limit })}
            </span>
          ) : null}
          <div className="flex items-center gap-2 t-caption text-text-muted">
            <ShieldCheck className="size-4 shrink-0" />
            {t('consentNote')}
          </div>
        </div>
      </header>

      {isError ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface-1 p-4 t-body">
          <span className="text-danger">{t('loadError')}</span>
          <button type="button" onClick={() => refetch()} className="h-10 rounded-md border border-line px-4 t-label hover:bg-surface-2">{t('retry')}</button>
        </div>
      ) : null}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-4 xl:grid-cols-5" data-testid="characters-grid">
        <li>
          {full ? (
            <button
              type="button"
              onClick={upgrade}
              data-testid="character-limit-upgrade"
              className="group flex h-full min-h-[240px] w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line bg-surface-1 p-4 text-center transition-colors hover:border-text-muted hover:bg-surface-2"
            >
              <span className="grid size-12 place-items-center rounded-full bg-surface-3 text-text"><Lock className="size-5" /></span>
              <span className="t-label text-text">{lim!.limit === 0 ? t('limit.paidTitle') : t('limit.fullTitle')}</span>
              <span className="t-caption text-text-muted">
                {lim!.nextPlan ? t(lim!.limit === 0 ? 'limit.paidBody' : 'limit.fullBody', { plan: nextName, next: lim!.nextLimit ?? 0 }) : t('limit.topBody')}
              </span>
              {lim!.nextPlan ? <span className="rounded-pill bg-ember px-4 py-2 t-label text-on-ember">{t('limit.upgrade', { plan: nextName })}</span> : null}
            </button>
          ) : (
            <Link
              href="/app/characters/new"
              data-testid="create-character"
              className="group flex h-full min-h-[240px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line bg-surface-1 p-4 text-center transition-colors hover:border-text-muted hover:bg-surface-2"
            >
              <span className="grid size-12 place-items-center rounded-full bg-surface-3 text-text transition-transform group-hover:scale-105"><Plus className="size-6" /></span>
              <span className="t-label text-text">{t('create')}</span>
              {/* real: 3–10 photos from the library, saving is free (each image made with @handle is priced by its model) */}
              <span className="t-caption text-text-muted">{t(isRealData() ? 'createHintReal' : 'createHint')}</span>
              {isRealData() ? null : <Credits value={characterTrainCost(table)} className="text-ember-ink" />}
            </Link>
          )}
        </li>
        {isLoading
          ? Array.from({ length: 3 }, (_, i) => <li key={i}><Skeleton className="aspect-[4/5] w-full rounded-lg" /></li>)
          : (data ?? []).map((c) => (
              <li key={c.id}>
                <Link href={`/app/characters/${c.id}`} className="group flex flex-col overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors hover:bg-surface-2" data-testid={`character-card-${c.handle}`}>
                  <div className="relative aspect-[4/5] overflow-hidden bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.coverUrl} alt={c.name} className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" loading="lazy" />
                    <div className="absolute start-2 top-2 flex gap-1">
                      <CharacterStatus c={c} />
                      {c.demo ? <DemoTag label={t('demo')} /> : null}
                    </div>
                    {c.status === 'training' ? (
                      <div className="absolute inset-x-2 bottom-2"><Progress value={c.trainingProgress} /></div>
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-0.5 p-3">
                    <span className="truncate t-label text-text">{c.name}</span>
                    <span className="flex items-center justify-between gap-2 t-caption text-text-muted">
                      <span className="truncate font-mono" dir="ltr">@{c.handle}</span>
                      <span className="inline-flex shrink-0 items-center gap-1"><Images className="size-3.5" /><span className="font-mono">{c.imageCount}</span></span>
                    </span>
                  </div>
                </Link>
              </li>
            ))}
      </ul>

      <section aria-labelledby="how-chars" className="grid gap-3 rounded-lg border border-line bg-surface-1 p-4 md:grid-cols-3 md:p-6">
        <h2 id="how-chars" className="sr-only">{t('how.title')}</h2>
        {(['one', 'two', 'three'] as const).map((k, i) => (
          <div key={k} className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-3 font-mono text-[13px] text-text">{i + 1}</span>
            <div className="flex flex-col gap-1">
              <span className="t-label text-text">{t(`${isRealData() ? 'howReal' : 'how'}.${k}.title`)}</span>
              <span className="t-caption text-text-muted">{t(`${isRealData() ? 'howReal' : 'how'}.${k}.body`)}</span>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
