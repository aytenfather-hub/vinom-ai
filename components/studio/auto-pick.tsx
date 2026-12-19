'use client';

import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api/client';
import { useFeature } from '@/lib/api/catalog';
import { Credits } from '@/components/ui/spark';
import { models as allModels } from '@/lib/catalog/models';

/** What the studio knows about the request, read when the user presses Auto. */
export interface AutoContext { prompt: string; hasImage: boolean; hasEnd?: boolean; sound?: boolean }
interface Pick { model: string; reason: string; credits: number; by: 'claude' | 'rule'; alternatives: { model: string; credits: number }[] }

/** «تلقائي ✨» inside the model dialog (flag `studio.auto_pick`). Suggests only: the user picks and still presses Generate. */
export function AutoPickPanel({ kind, context, onUse }: { kind: 'image' | 'video'; context: () => AutoContext; onUse: (slug: string) => void }) {
  const on = useFeature('studio.auto_pick');
  const t = useTranslations('studio.auto');
  const locale = useLocale();
  const [busy, setBusy] = React.useState(false);
  const [pick, setPick] = React.useState<Pick | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  if (!on) return null;
  const name = (slug: string) => allModels.find((m) => m.slug === slug)?.name ?? slug;
  const run = async () => {
    const c = context();
    if (!c.prompt.trim() && !c.hasImage) { setErr(t('needPrompt')); return; }
    setBusy(true); setErr(null); setPick(null);
    try {
      setPick(await api<Pick>('/api/auto-pick', { body: { kind, prompt: c.prompt, hasImage: c.hasImage, hasEnd: !!c.hasEnd, sound: !!c.sound, locale: locale === 'ar' ? 'ar' : 'en' } }));
    } catch (e) {
      setErr(e instanceof ApiClientError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 rounded-md border border-line bg-surface-2 p-3" data-testid="auto-pick">
      <div className="flex items-center justify-between gap-3">
        <span className="t-caption text-text-muted">{t('hint')}</span>
        <button type="button" onClick={run} disabled={busy} className="inline-flex items-center gap-1.5 rounded-md bg-ultra px-3 py-1.5 t-label text-white disabled:opacity-60" data-testid="auto-pick-run">
          <Sparkles className="size-4" />{busy ? t('thinking') : t('button')}
        </button>
      </div>
      {err && <p className="mt-2 t-caption text-danger">{err}</p>}
      {pick && (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="t-label text-text">{name(pick.model)}</span>
            <Credits value={pick.credits} className="text-[12px] text-ember-ink" />
          </div>
          <p className="t-caption text-text">{pick.reason}</p>
          <span className="t-caption text-text-muted">{pick.by === 'claude' ? t('by_claude') : t('by_rule')}</span>
          {pick.alternatives.length > 0 && (
            <span className="t-caption text-text-muted">{t('alts')}: {pick.alternatives.map((a) => `${name(a.model)} (${a.credits}✦)`).join(' · ')}</span>
          )}
          <button type="button" onClick={() => onUse(pick.model)} className="self-start rounded-md border border-text px-3 py-1.5 t-label text-text hover:bg-surface-3" data-testid="auto-pick-use">{t('use')}</button>
        </div>
      )}
    </div>
  );
}
