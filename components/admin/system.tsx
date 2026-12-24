'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { DatabaseBackup, ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { useAdmin, useAdminAction } from '@/lib/api/admin';
import { cn, fmtNumber } from '@/lib/utils';
import { ErrorState, Mono, PageHeader, Section, When } from './kit';

type Meter = { id: 'dbSize' | 'storageSize' | 'dbConnections' | 'realtime' | 'mau' | 'egress'; used: number | null; limit: number; unit: 'bytes' | 'count'; pct: number | null; level: 'ok' | 'warn' | 'critical' | 'unknown'; peak?: number | null };
type Backup = {
  id: string; created_at: string; finished_at: string | null; trigger: 'nightly' | 'manual'; ok: boolean | null; object_key: string | null;
  bytes: number | null; tables: number | null; rows: number | null; restore_ok: boolean | null; restore_ms: number | null; error: string | null;
  restore_detail: { tables?: number; rows?: number; policies?: number; functions?: number } | null;
};
type Data = {
  setup: { r2: boolean; separateBucket: boolean; key: 'BACKUP_PASSPHRASE' | 'SUPABASE_SECRET_KEY' | null; keep: number };
  nightly: boolean; requested: boolean; backups: Backup[];
  usage: { at: string; meters: Meter[]; storageByBucket: Record<string, number>; users: number; samples: number } | null;
};

const SUPABASE_USAGE_URL = 'https://supabase.com/dashboard/org/_/usage';

/** Admin → System: free nightly database backups (R2, restore-tested) and Supabase usage against the Free plan. */
export function SystemPage() {
  const t = useTranslations('admin.system');
  const locale = useLocale();
  const q = useAdmin<Data>('system', {}, { poll: (d) => (d?.requested || d?.backups.some((b) => b.ok == null) ? 5000 : false) });
  const run = useAdminAction<void>(() => ({ path: 'system', body: { action: 'backup' } }), { success: t('backup.requested') });
  const d = q.data;
  const busy = !!d && (d.requested || d.backups.some((b) => b.ok == null && !b.finished_at));
  const lastGood = d?.backups.find((b) => b.ok);

  const stateOf = (b: Backup) => (b.ok == null ? 'running' : b.ok ? 'ok' : 'failed');
  const StateCell = ({ b }: { b: Backup }) => (
    <>
      <Badge variant={b.ok == null ? 'outline' : b.ok ? 'success' : 'danger'}>{b.ok == null ? t('backup.running') : b.ok ? t('backup.ok') : t('backup.failed')}</Badge>
      {b.error ? <p className="mt-1 max-w-xs break-words text-start text-danger [overflow-wrap:anywhere]" dir="ltr" lang="en">{b.error}</p> : null}
    </>
  );
  const SizeCell = ({ b }: { b: Backup }) => (
    <>
      {b.bytes != null ? <span dir="ltr">{bytes(b.bytes, locale)}</span> : '—'}
      {b.rows != null ? (
        <span className="block text-text-muted">
          {b.tables != null ? t('backup.rows', { rows: fmtNumber(b.rows, locale), tables: fmtNumber(b.tables, locale) }) : t('backup.rowsOnly', { rows: fmtNumber(b.rows, locale) })}
        </span>
      ) : null}
    </>
  );
  const RestoreCell = ({ b }: { b: Backup }) => (b.restore_ok == null ? <>—</> : (
    <>
      <Badge variant={b.restore_ok ? 'success' : 'danger'}>{b.restore_ok ? t('backup.restoreOk') : t('backup.restoreFailed')}</Badge>
      {/* numbers only for a restore that ran: a failed start has nothing true to count */}
      {b.restore_ok && b.restore_detail?.rows != null ? (
        <span className="block text-text-muted">{t('backup.restoreDetail', { rows: fmtNumber(b.restore_detail.rows, locale), policies: fmtNumber(b.restore_detail.policies ?? 0, locale), s: fmtNumber(Math.round((b.restore_ms ?? 0) / 100) / 10, locale) })}</span>
      ) : null}
    </>
  ));

  return (
    <div>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button className="min-h-11" onClick={() => run.mutate()} disabled={!d || busy || run.isPending || !d.setup.r2} data-testid="system-backup-now">
            <DatabaseBackup className="size-4" />
            {busy ? t('backup.running') : t('backup.now')}
          </Button>
        }
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !d ? <Skeleton className="h-96 rounded-lg" /> : (
        <div className="flex flex-col gap-4">
          <Section title={t('backup.title')}>
            <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="system-backup-summary">
              <Badge variant={d.nightly ? 'success' : 'warning'}>{d.nightly ? t('backup.nightlyOn') : t('backup.nightlyOff')}</Badge>
              <Badge variant={d.setup.r2 ? 'outline' : 'danger'}>{d.setup.r2 ? t('backup.r2Ok') : t('backup.r2Missing')}</Badge>
              <Badge variant="outline">{t('backup.keep', { n: d.setup.keep })}</Badge>
              {lastGood ? <span className="t-caption text-text-muted">{t('backup.lastGood')} <When iso={lastGood.created_at} relative /></span> : <span className="t-caption text-danger">{t('backup.noneYet')}</span>}
            </div>
            <p className="mb-1 t-caption text-text-muted">{t('backup.how')}</p>
            <p className="mb-3 t-caption text-text-muted">
              {d.setup.key === 'BACKUP_PASSPHRASE' ? t('backup.keyPassphrase') : t('backup.keySecret')}{' '}
              {!d.setup.separateBucket ? t('backup.sameBucket') : null}
            </p>
            {d.backups.length === 0 ? (
              <p className="rounded-md border border-dashed border-line p-4 text-center t-body text-text-muted">{t('backup.empty')}</p>
            ) : (
              <>
              {/* phones: one card per backup, nothing cut off */}
              <ul className="flex flex-col gap-2 sm:hidden" data-testid="system-backups-list">
                {d.backups.map((b) => (
                  <li key={b.id} className="rounded-md border border-line p-3 t-caption" data-state={stateOf(b)}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span><When iso={b.created_at} /> <span className="text-text-muted">· {t(`backup.trigger.${b.trigger}`)}</span></span>
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
                      <dt className="text-text-muted">{t('backup.state')}</dt><dd className="min-w-0"><StateCell b={b} /></dd>
                      <dt className="text-text-muted">{t('backup.size')}</dt><dd className="tabular-nums"><SizeCell b={b} /></dd>
                      <dt className="text-text-muted">{t('backup.restore')}</dt><dd><RestoreCell b={b} /></dd>
                    </dl>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[560px] text-start t-caption" data-testid="system-backups">
                  <thead className="text-text-muted">
                    <tr className="border-b border-line">
                      <th className="py-2 text-start font-medium">{t('backup.when')}</th>
                      <th className="py-2 text-start font-medium">{t('backup.state')}</th>
                      <th className="py-2 text-start font-medium">{t('backup.size')}</th>
                      <th className="py-2 text-start font-medium">{t('backup.restore')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.backups.map((b) => (
                      <tr key={b.id} className="border-b border-line/60 align-top" data-state={stateOf(b)}>
                        <td className="py-2 pe-3"><When iso={b.created_at} /> <span className="text-text-muted">· {t(`backup.trigger.${b.trigger}`)}</span></td>
                        <td className="py-2 pe-3"><StateCell b={b} /></td>
                        <td className="py-2 pe-3 tabular-nums"><SizeCell b={b} /></td>
                        <td className="py-2"><RestoreCell b={b} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
            <p className="mt-3 t-caption text-text-muted">{t('backup.restoreHow')}</p>
            <p className="mt-1 text-start" dir="ltr"><Mono className="text-text">node scripts/db-restore.mjs &lt;file&gt; --sql restore.sql</Mono></p>
          </Section>

          <Section title={t('usage.title')}>
            {!d.usage ? <p className="t-body text-text-muted">{t('usage.empty')}</p> : (
              <>
                <p className="mb-3 t-caption text-text-muted">{t('usage.note')} <When iso={d.usage.at} relative /></p>
                <ul className="grid gap-3 sm:grid-cols-2" data-testid="system-usage">
                  {d.usage.meters.map((m) => <MeterRow key={m.id} m={m} locale={locale} />)}
                </ul>
              </>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

function MeterRow({ m, locale }: { m: Meter; locale: string }) {
  const t = useTranslations('admin.system.usage');
  const shown = m.peak ?? m.used;
  const value = (n: number) => (m.unit === 'bytes' ? bytes(n, locale) : fmtNumber(n, locale));
  const tone = m.level === 'critical' ? 'bg-danger' : m.level === 'warn' ? 'bg-warning' : 'bg-success';
  return (
    <li className="rounded-lg border border-line bg-surface-1 p-3" data-testid={`usage-${m.id}`} data-level={m.level}>
      <div className="flex items-center justify-between gap-2">
        <p className="t-label text-text">{t(`meter.${m.id}`)}</p>
        {m.level === 'unknown' ? <Badge variant="outline">{t('notMeasured')}</Badge>
          : <Badge variant={m.level === 'ok' ? 'success' : m.level === 'warn' ? 'warning' : 'danger'}>{m.level === 'ok' ? t('ok') : t('alert', { pct: fmtNumber(m.pct ?? 0, locale) })}</Badge>}
      </div>
      {m.level === 'unknown' ? (
        <p className="mt-2 t-caption text-text-muted">
          {t('egressHow', { limit: value(m.limit) })}{' '}
          <a href={SUPABASE_USAGE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ember-ink underline underline-offset-2">{t('openDashboard')}<ExternalLink className="size-3" /></a>
        </p>
      ) : (
        <>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, m.pct ?? 0)} aria-label={t(`meter.${m.id}`)}>
            <div className={cn('h-full rounded-full', tone)} style={{ width: `${Math.min(100, Math.max(1, m.pct ?? 0))}%` }} />
          </div>
          <p className="mt-1.5 t-caption tabular-nums text-text-muted">
            <span dir="ltr">{value(shown ?? 0)} / {value(m.limit)}</span> · {fmtNumber(m.pct ?? 0, locale)}%
            {m.peak != null ? <span> · {t('peak')}</span> : null}
          </p>
        </>
      )}
    </li>
  );
}

function bytes(n: number, locale: string) {
  const u = [['GB', 1024 ** 3], ['MB', 1024 ** 2], ['KB', 1024]] as const;
  for (const [name, size] of u) if (n >= size) return `${fmtNumber(Math.round((n / size) * 10) / 10, locale)} ${name}`;
  return `${fmtNumber(n, locale)} B`;
}
