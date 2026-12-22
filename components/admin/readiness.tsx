'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/card';
import { useAdmin } from '@/lib/api/admin';
import { ErrorState, Mono, PageHeader, Section } from './kit';

type Check = { id: string; state: 'ok' | 'missing' | 'warn' | 'info'; env?: string[]; where?: 'hostinger' | 'stripe' | 'admin'; detail?: Record<string, string | boolean> };
type Data = { checks: Check[]; webhookUrl: string; events: string[]; required: string[]; ready: boolean };
const VARIANT = { ok: 'success', missing: 'danger', warn: 'warning', info: 'outline' } as const;

/** Admin → Payments readiness: what is set and what is missing, by setting name only (values are never shown). */
export function ReadinessPage() {
  const t = useTranslations('admin.readiness');
  const q = useAdmin<Data>('readiness');
  const d = q.data;
  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !d ? <Skeleton className="h-64 rounded-lg" /> : (
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-line bg-surface-1 p-4" data-testid="readiness-summary">
            <Badge variant={d.ready ? 'success' : 'danger'}>{d.ready ? t('ready') : t('notReady')}</Badge>
            <p className="mt-2 t-body text-text-muted">{t('safe')}</p>
          </div>
          <Section title={t('checksTitle')}>
            <ul className="flex flex-col divide-y divide-line" data-testid="readiness-checks">
              {d.checks.map((c) => (
                <li key={c.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:gap-4" data-state={c.state}>
                  <Badge variant={VARIANT[c.state]} className="w-fit shrink-0">{t(`state.${c.state}`)}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="t-label text-text">{t(`check.${c.id}.title`, detailVars(c))}</p>
                    <p className="t-caption text-text-muted">{t(`check.${c.id}.body`, detailVars(c))}</p>
                    {c.env?.length && c.state !== 'ok' ? (
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 t-caption text-text-muted">
                        {c.env.map((n) => <Mono key={n} className="text-text">{n}</Mono>)}
                        {c.where ? <span>← {t(`where.${c.where}`)}</span> : null}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
          <Section title={t('webhookTitle')}>
            <p className="mb-2 t-caption text-text-muted">{t('webhookBody')}</p>
            <p className="mb-3"><Mono className="break-all text-text">{d.webhookUrl}</Mono></p>
            <ul className="flex flex-wrap gap-1.5" lang="en" translate="no">
              {d.events.map((e) => <li key={e}><Badge variant={d.required.includes(e) ? 'pro' : 'outline'} className="font-mono">{e}</Badge></li>)}
            </ul>
            <p className="mt-2 t-caption text-text-muted">{t('requiredNote')}</p>
          </Section>
        </div>
      )}
    </div>
  );
}

function detailVars(c: Check): Record<string, string> {
  const out: Record<string, string> = {};
  // isolate each value (versions, hosts, event names) so it keeps its left-to-right order inside Arabic text
  for (const [k, v] of Object.entries(c.detail ?? {})) out[k] = `\u2068${typeof v === 'boolean' ? (v ? 'ON' : 'OFF') : String(v)}\u2069`;
  return out;
}
