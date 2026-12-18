'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter as useRawRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/card';
import { ApiClientError } from '@/lib/api/client';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ layout pieces */

export function SectionHeader({ title, description, actions }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="t-display-m">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl t-body text-text-muted">{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function SettingsCard({ title, description, actions, children, className, bodyClassName, id, testId }: {
  title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode; className?: string; bodyClassName?: string; id?: string; testId?: string;
}) {
  return (
    <section id={id} data-testid={testId} className={cn('rounded-lg border border-line bg-surface-1', className)}>
      {title || description || actions ? (
        <header className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 md:px-6 md:pt-5">
          <div className="min-w-0 flex-1">
            {title ? <h2 className="text-[16px] font-semibold text-text">{title}</h2> : null}
            {description ? <p className="mt-1 t-body text-text-muted">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('px-4 pb-4 pt-4 md:px-6 md:pb-6', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Label/description on the start side, control on the end side. Stacks on very small screens when `stack`. */
export function SettingRow({ label, description, children, htmlFor, className, stack }: {
  label: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; htmlFor?: string; className?: string; stack?: boolean;
}) {
  return (
    <div className={cn('flex gap-3 border-t border-line py-3.5 first:border-t-0 first:pt-0 last:pb-0', stack ? 'flex-col sm:flex-row sm:items-center sm:justify-between' : 'items-center justify-between', className)}>
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="block t-label text-text">{label}</label>
        {description ? <p className="mt-0.5 t-caption text-text-muted">{description}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-40 rounded-lg" />)}
    </div>
  );
}

/* ------------------------------------------------------------------ errors */

/** Server/zod error key → translated text (settings.errors.*), generic fallback. */
export function useErrorText() {
  const t = useTranslations('settings.errors');
  return React.useCallback((key?: string | null) => (key ? (t.has(key) ? t(key) : t('generic')) : undefined), [t]);
}
export const apiErrorKey = (e: unknown) => (e instanceof ApiClientError ? e.message : 'generic');
export const apiErrorField = (e: unknown) => (e instanceof ApiClientError ? (e.data?.field as string | undefined) : undefined);

export function useToastError() {
  const err = useErrorText();
  return React.useCallback((e: unknown) => { toast.error(err(apiErrorKey(e))); }, [err]);
}

/* ------------------------------------------------------------------ form state */

type Parser = { safeParse: (v: unknown) => { success: true; data: unknown } | { success: false; error: z.ZodError } };

/**
 * Tiny form state: values seeded from server data, zod validation with translation-key messages,
 * `dirty` against the last saved snapshot (drives the save bar + unsaved-changes guard).
 */
export function useSettingsForm<T extends object>(source: T | undefined, schema: Parser) {
  const [base, setBase] = React.useState<T | undefined>(source);
  const [values, setValues] = React.useState<T | undefined>(source);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = values !== undefined && base !== undefined && JSON.stringify(values) !== JSON.stringify(base);
  const dirtyRef = React.useRef(dirty);
  dirtyRef.current = dirty;
  const srcKey = source === undefined ? '' : JSON.stringify(source);
  React.useEffect(() => {
    if (source === undefined || dirtyRef.current) return;
    setBase(source);
    setValues(source);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcKey]);

  const set = React.useCallback(<K extends keyof T>(k: K, v: T[K]) => {
    setValues((old) => (old ? { ...old, [k]: v } : old));
    setErrors((e) => {
      if (!((k as string) in e)) return e;
      const n = { ...e };
      delete n[k as string];
      return n;
    });
  }, []);
  const validate = React.useCallback((): T | null => {
    const r = schema.safeParse(values);
    if (r.success) { setErrors({}); return r.data as T; }
    const next: Record<string, string> = {};
    for (const i of r.error.issues) { const p = i.path.map(String).join('.'); if (!next[p]) next[p] = i.message; }
    setErrors(next);
    return null;
  }, [schema, values]);
  const reset = React.useCallback(() => { setValues(base); setErrors({}); }, [base]);
  /** Mark the given values as saved. */
  const commit = React.useCallback((v: T) => { setBase(v); setValues(v); setErrors({}); }, []);
  const setFieldError = React.useCallback((path: string, key: string) => setErrors((e) => ({ ...e, [path]: key })), []);
  return { values, set, setValues, errors, setFieldError, validate, reset, commit, dirty, ready: values !== undefined };
}

/* ------------------------------------------------------------------ save bar + guard */

export function SaveBar({ dirty, saving, onSave, onDiscard, testId = 'settings-save' }: { dirty: boolean; saving?: boolean; onSave: () => void; onDiscard: () => void; testId?: string }) {
  const t = useTranslations('settings');
  return (
    <AnimatePresence>
      {dirty ? (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
          className="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-3 p-2 ps-4 shadow-pop pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          role="region"
          aria-label={t('unsaved.title')}
        >
          <span className="t-label text-text">{t('unsaved.title')}</span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onDiscard} disabled={saving} data-testid={`${testId}-discard`}>{t('unsaved.discard')}</Button>
            <Button variant="primary" size="sm" className="px-4" onClick={onSave} disabled={saving} data-testid={testId}>{saving ? t('saving') : t('unsaved.save')}</Button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Unsaved-changes guard: intercepts in-app link clicks (capture phase, before Next's Link handler) and tab close
 * while `dirty`. Returns the confirm dialog element to render.
 */
export function useUnsavedGuard(dirty: boolean) {
  const t = useTranslations('settings');
  const router = useRawRouter();
  const [pending, setPending] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(url.pathname + url.search + url.hash);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(v) => { if (!v) setPending(null); }}
      title={t('guard.title')}
      description={t('guard.body')}
      confirmLabel={t('guard.leave')}
      cancelLabel={t('guard.stay')}
      danger
      onConfirm={() => { const href = pending; setPending(null); if (href) router.push(href); }}
    />
  );
}

/** Save handler wrapper: toast on success / translated error, maps field errors back into the form. */
export function useSaver() {
  const t = useTranslations('settings');
  const err = useErrorText();
  return React.useCallback(async <R,>(fn: () => Promise<R>, opts: { success?: string; onFieldError?: (field: string, key: string) => void } = {}): Promise<R | null> => {
    try {
      const r = await fn();
      toast.success(opts.success ?? t('savedToast'));
      return r;
    } catch (e) {
      const field = apiErrorField(e);
      if (field && opts.onFieldError) opts.onFieldError(field, apiErrorKey(e));
      toast.error(err(apiErrorKey(e)));
      return null;
    }
  }, [t, err]);
}

/** Copy to clipboard with toast. */
export function useCopy() {
  const t = useTranslations('settings');
  return React.useCallback(async (text: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label ?? t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }, [t]);
}

/** Trigger a browser download of a Blob. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
