'use client';
import { isRealData } from '@/lib/env';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Images, ShieldCheck } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useCharacters } from '@/lib/api/characters';
import { Skeleton } from '@/components/ui/card';
import { DemoTag } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Progress } from '@/components/ui/controls';
import { characterTrainCost } from '@/lib/catalog/tool-prices';
import { useDisplayTable } from '@/lib/api/catalog-prices';
import { CharacterStatus } from './parts';

export function CharactersGrid() {
  const table = useDisplayTable();
  const t = useTranslations('characters');
  const { data, isLoading, isError, refetch } = useCharacters();

  return (
    <div className="container-page flex flex-col gap-6 py-8 md:py-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="t-display-l">{t('title')}</h1>
          <p className="max-w-2xl t-body text-text-muted">{t(isRealData() ? 'subtitleReal' : 'subtitle')}</p>
        </div>
        <div className="flex items-center gap-2 t-caption text-text-muted">
          <ShieldCheck className="size-4 shrink-0" />
          {t('consentNote')}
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
          <Link
            href="/app/characters/new"
            data-testid="create-character"
            className="group flex h-full min-h-[240px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line bg-surface-1 p-4 text-center transition-colors hover:border-text-muted hover:bg-surface-2"
          >
            <span className="grid size-12 place-items-center rounded-full bg-surface-3 text-text transition-transform group-hover:scale-105"><Plus className="size-6" /></span>
            <span className="t-label text-text">{t('create')}</span>
            <span className="t-caption text-text-muted">{t('createHint')}</span>
            <Credits value={characterTrainCost(table)} className="text-ember-ink" />
          </Link>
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
