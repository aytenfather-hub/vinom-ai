'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useAdmin } from '@/lib/api/admin';
import { ErrorState, FilterSelect, KpiCard, PageHeader, Section, Toolbar } from './kit';
import { Skeleton } from '@/components/ui/card';

type Count = { key: string; n: number };
type Stats = {
  days: number; total: number; skippedAll: number; usernameChanged: number;
  answered: Record<'usage' | 'goal' | 'experience' | 'try' | 'heard' | 'pain' | 'username', number>;
  usage: Count[]; goal: Count[]; experience: Count[]; interests: Count[]; heardFrom: Count[]; heardAi: Count[]; pain: Count[];
};

/** Which welcome-answer translation each question's keys use (the same words people saw). */
const LABELS: Record<'usage' | 'goal' | 'experience' | 'interests' | 'heardFrom' | 'heardAi' | 'pain', { step: keyof Stats['answered']; label: (k: string) => string }> = {
  usage: { step: 'usage', label: (k) => `welcome.usage.options.${k}.title` },
  goal: { step: 'goal', label: (k) => `welcome.goal.options.${k}` },
  experience: { step: 'experience', label: (k) => `welcome.experience.options.${k}.title` },
  interests: { step: 'try', label: (k) => `onboarding.interests.${k}` },
  heardFrom: { step: 'heard', label: (k) => `welcome.heard.options.${k}` },
  heardAi: { step: 'heard', label: (k) => `welcome.heard.ai.${k}` },
  pain: { step: 'pain', label: (k) => `welcome.pain.options.${k}` },
};

/** Admin → Welcome answers: how new people answered the 8 welcome questions (counts only). */
export function WelcomeAnswersPage() {
  const t = useTranslations('admin.welcome');
  const ta = useTranslations('auth');
  const locale = useLocale();
  const [days, setDays] = React.useState('30');
  const q = useAdmin<Stats>('welcome', { days });
  const d = q.data;
  const nf = new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en');
  const newCount = d?.experience.find((x) => x.key === 'new')?.n ?? 0;

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Toolbar>
        <FilterSelect label={t('period')} value={days} onChange={setDays} options={['7', '30', '90', '365'].map((v) => ({ value: v, label: t('days', { n: Number(v) }) }))} />
      </Toolbar>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="welcome-kpis">
        <KpiCard label={t('kpi.total')} value={d ? nf.format(d.total) : '—'} />
        <KpiCard label={t('kpi.skippedAll')} value={d ? nf.format(d.skippedAll) : '—'} />
        <KpiCard label={t('kpi.experienceNew')} value={d ? nf.format(newCount) : '—'} />
        <KpiCard label={t('kpi.usernameChanged')} value={d ? nf.format(d.usernameChanged) : '—'} />
      </div>
      {!d && !q.isError ? (
        <div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-48 rounded-lg" />)}</div>
      ) : d && d.total === 0 ? (
        <Section title={t('title')}><p className="t-body text-text-muted" data-testid="welcome-empty">{t('empty')}</p></Section>
      ) : d ? (
        <div className="grid gap-4 lg:grid-cols-2" data-testid="welcome-questions">
          {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((qk) => {
            const rows = d[qk];
            const asked = qk === 'heardAi' ? (d.heardFrom.find((x) => x.key === 'ai')?.n ?? 0) : d.answered[LABELS[qk].step];
            const max = Math.max(1, ...rows.map((r) => r.n));
            return (
              <Section key={qk} title={t(`q.${qk}`)}>
                <p className="mb-3 t-caption text-text-muted">{t('answered', { n: nf.format(asked), total: nf.format(d.total) })}</p>
                <ul className="flex flex-col gap-2" data-testid={`welcome-q-${qk}`}>
                  {rows.map((r) => (
                    <li key={r.key} className="grid grid-cols-[minmax(0,15rem)_1fr_auto] items-center gap-3">
                      <span className="truncate t-body-s text-text" title={ta.has(LABELS[qk].label(r.key)) ? ta(LABELS[qk].label(r.key)) : r.key}>{ta.has(LABELS[qk].label(r.key)) ? ta(LABELS[qk].label(r.key)) : r.key}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                        <span className="block h-full rounded-full bg-ember" style={{ width: `${(r.n / max) * 100}%` }} />
                      </span>
                      <span className="w-16 text-end font-mono t-caption text-text-muted">
                        {nf.format(r.n)}{asked ? ` · ${Math.round((r.n / asked) * 100)}%` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
