'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea, Field } from '@/components/ui/input';
import { Select } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn, fmtDate, fmtRelative } from '@/lib/utils';
import { ApiClientError } from '@/lib/api/client';

/** Shared building blocks for the admin area (tables, filters, status, reason dialogs). */

export function PageHeader({ title, description, actions, children }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:mb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="t-display-m uppercase">{title}</h1>
          {description ? <p className="mt-1 t-body text-text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mb-3 flex flex-wrap items-center gap-2', className)}>{children}</div>;
}

/** Debounced search input. */
export function SearchInput({ value, onChange, placeholder, className, testId }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; testId?: string }) {
  const t = useTranslations('admin.common');
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  React.useEffect(() => {
    if (v === value) return;
    const id = setTimeout(() => onChange(v), 250);
    return () => clearTimeout(id);
  }, [v, value, onChange]);
  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
      <Input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder ?? t('search')} aria-label={placeholder ?? t('search')} className="h-10 ps-9 pe-9" data-testid={testId} />
      {v ? (
        <button type="button" onClick={() => { setV(''); onChange(''); }} className="absolute end-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('clear')}>
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

const ALL = '__all';
/** Select with an "All" option; value '' = all. */
export function FilterSelect({ value, onChange, options, label, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: React.ReactNode }[]; label: string; className?: string }) {
  const t = useTranslations('admin.common');
  return (
    <Select
      ariaLabel={label}
      value={value || ALL}
      onValueChange={(v) => onChange(v === ALL ? '' : v)}
      options={[{ value: ALL, label: `${label}: ${t('all')}` }, ...options.map((o) => ({ ...o, label: <>{label}: {o.label}</> }))]}
      className={cn('h-10 w-auto min-w-36', className)}
    />
  );
}

export function DateInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="flex h-10 items-center gap-2 rounded-md border border-line bg-surface-2 ps-3 pe-1 t-label text-text-muted">
      <span className="shrink-0">{label}</span>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 min-w-0 bg-transparent font-mono text-[13px] text-text outline-none" aria-label={label} />
    </label>
  );
}

export type Column<T> = { key: string; header: React.ReactNode; cell: (row: T) => React.ReactNode; className?: string; headClassName?: string };

/** Table inside its own horizontal scroll container (never overflows the page at 390px). */
export function DataTable<T>({ columns, rows, rowKey, onRowClick, loading, empty, minWidth = 760, testId, rowClassName }: {
  columns: Column<T>[]; rows: T[] | undefined; rowKey: (r: T) => string; onRowClick?: (r: T) => void; loading?: boolean; empty?: React.ReactNode; minWidth?: number; testId?: string; rowClassName?: (r: T) => string | undefined;
}) {
  const t = useTranslations('admin.common');
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface-1" data-testid={testId}>
      <table className="w-full border-collapse text-start" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-line">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('h-10 whitespace-nowrap px-3 text-start t-caption font-semibold uppercase tracking-wide text-text-muted first:ps-4 last:pe-4', c.headClassName)}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && !rows?.length
            ? Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  {columns.map((c) => <td key={c.key} className="px-3 py-3 first:ps-4 last:pe-4"><Skeleton className="h-4 w-full max-w-40" /></td>)}
                </tr>
              ))
            : rows?.map((r) => (
                <tr
                  key={rowKey(r)}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(r); } : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn('border-b border-line t-body transition-colors last:border-0', onRowClick && 'cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none', rowClassName?.(r))}
                >
                  {columns.map((c) => <td key={c.key} className={cn('px-3 py-2.5 align-middle first:ps-4 last:pe-4', c.className)}>{c.cell(r)}</td>)}
                </tr>
              ))}
        </tbody>
      </table>
      {!loading && rows && rows.length === 0 ? <div className="px-4 py-12 text-center t-body text-text-muted">{empty ?? t('empty')}</div> : null}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const t = useTranslations('admin.common');
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 t-caption text-text-muted">
      <span>{t('total', { count: total })}</span>
      <div className="flex items-center gap-2">
        <Button size="icon-sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('prev')}><ChevronLeft className="rtl:-scale-x-100" /></Button>
        <span className="font-mono">{t('page', { page, pages })}</span>
        <Button size="icon-sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('next')} data-testid="admin-next-page"><ChevronRight className="rtl:-scale-x-100" /></Button>
      </div>
    </div>
  );
}

const TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'pro' | 'outline'> = {
  active: 'success', succeeded: 'success', paid: 'success', approved: 'success', won: 'success', enabled: 'success', closed: 'neutral',
  suspended: 'warning', pending: 'warning', queued: 'neutral', running: 'pro', open: 'pro', under_review: 'warning', needs_response: 'warning', disputed: 'warning',
  banned: 'danger', failed: 'danger', refunded: 'outline', removed: 'danger', dismissed: 'outline', warned: 'warning', lost: 'danger', canceled: 'outline', disabled: 'outline',
  high: 'danger', normal: 'neutral', low: 'outline', admin: 'pro', settled: 'success', reversed: 'outline',
};
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations('admin.status');
  return <Badge variant={TONE[status] ?? 'neutral'} className={className}>{t.has(status) ? t(status) : status}</Badge>;
}

export function KpiCard({ label, value, hint, icon, tone }: { label: React.ReactNode; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; tone?: 'success' | 'warning' | 'danger' }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-surface-1 p-4">
      <div className="flex items-center justify-between gap-2 t-caption text-text-muted">
        <span className="truncate">{label}</span>
        {icon ? <span className="text-text-muted [&_svg]:size-4">{icon}</span> : null}
      </div>
      <div className={cn('truncate font-mono text-[24px] font-semibold leading-none text-text', tone === 'success' && 'text-success', tone === 'warning' && 'text-warning', tone === 'danger' && 'text-danger')}>{value}</div>
      {hint ? <div className="line-clamp-2 t-caption text-text-muted">{hint}</div> : null}
    </div>
  );
}

export function Section({ title, actions, children, className }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-lg border border-line bg-surface-1 p-4 md:p-5', className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-text">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function When({ iso, relative }: { iso?: string | null; relative?: boolean }) {
  const locale = useLocale();
  const t = useTranslations('admin.common');
  if (!iso) return <span className="text-text-muted">{t('never')}</span>;
  return (
    <time dateTime={iso} title={fmtDate(iso, locale, { dateStyle: 'medium', timeStyle: 'short' })} className="whitespace-nowrap text-text-muted">
      {relative ? fmtRelative(iso, locale) : fmtDate(iso, locale, { dateStyle: 'medium' })}
    </time>
  );
}

export function Mono({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('font-mono text-[12px] text-text-muted', className)} dir="ltr">{children}</span>;
}

/**
 * Dialog that requires a written reason before confirming (credit adjust, ban, refund …).
 * `children` renders extra fields above the reason.
 */
export function ReasonDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, danger, pending, children, required = true, minLength = 3, disabled, testId }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; description?: React.ReactNode; confirmLabel: string;
  onConfirm: (reason: string) => void | Promise<unknown>; danger?: boolean; pending?: boolean; children?: React.ReactNode; required?: boolean; minLength?: number; disabled?: boolean; testId?: string;
}) {
  const t = useTranslations('admin.common');
  const [reason, setReason] = React.useState('');
  const [touched, setTouched] = React.useState(false);
  React.useEffect(() => { if (!open) { setReason(''); setTouched(false); } }, [open]);
  const invalid = required && reason.trim().length < minLength;
  const id = React.useId();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" data-testid={testId}>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={async (e) => {
            e.preventDefault();
            setTouched(true);
            if (invalid || disabled) return;
            await onConfirm(reason.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {children}
            <Field label={required ? t('reasonRequired') : t('reasonOptional')} htmlFor={id} error={touched && invalid ? t('reasonError', { min: minLength }) : undefined}>
              <Textarea id={id} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} onBlur={() => setTouched(true)} placeholder={t('reasonPlaceholder')} aria-invalid={touched && invalid} data-testid="reason-input" maxLength={300} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
            <Button type="submit" variant={danger ? 'danger' : 'secondary'} className={danger ? undefined : 'bg-text text-ink hover:bg-text hover:opacity-90'} disabled={pending || disabled || (touched && invalid)} data-testid="reason-confirm">
              {pending ? t('saving') : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Small "Demo" marker for seeded admin content. */
export function DemoNote() {
  const t = useTranslations('admin');
  return <span className="demo-badge">{t('demo')}</span>;
}

/** Load error box. A section the server has not connected to real data yet ("coming_soon") says so instead. */
export function ErrorState({ onRetry, error }: { onRetry?: () => void; error?: unknown }) {
  const t = useTranslations('admin.common');
  if (error instanceof ApiClientError && error.code === 'coming_soon') {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-line bg-surface-1 px-4 py-10 text-center" data-testid="admin-coming-soon">
        <Badge variant="outline">{t('soon')}</Badge>
        <p className="max-w-md t-body text-text-muted">{t('soonBody')}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface-1 px-4 py-10 text-center">
      <p className="t-body text-text-muted">{t('error')}</p>
      {onRetry ? <Button variant="outline" size="sm" onClick={onRetry}>{t('retry')}</Button> : null}
    </div>
  );
}

export const pct = (n: number, digits = 1) => `${(n * 100).toFixed(digits)}%`;
// Money in the admin is always shown as "$1,234.50" (Western digits, same symbol in both locales).
export const usd = (n: number, _locale: string, digits = 2) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
