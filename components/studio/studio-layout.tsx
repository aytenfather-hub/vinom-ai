'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { SlidersHorizontal } from 'lucide-react';
import { BottomSheet } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

/**
 * Studio layout used by every generator (image, video, audio, edit tools, apps…).
 *  Desktop (≥ lg): settings panel on the start side (360px, surface-1, radius-lg) + results on the other side.
 *  Mobile: results full width; a sticky bottom bar with [Settings] + Generate; the panel opens as a Bottom Sheet.
 *
 *  <StudioLayout
 *    header={<PillTabs …/>}          // optional, above the panel content (e.g. Create / Edit / Motion)
 *    panel={<>…settings…</>}
 *    footer={<GenerateButton …/>}   // pinned at the bottom of the panel / sheet / mobile bar
 *    mobileSummary={<span>Ember Motion 2 · 5s</span>}
 *    results={<ResultsPanel …/>}
 *  />
 */
export function StudioLayout({ header, panel, footer, results, mobileSummary, className, panelWidth = 360 }: {
  header?: React.ReactNode; panel: React.ReactNode; footer: React.ReactNode; results: React.ReactNode; mobileSummary?: React.ReactNode; className?: string; panelWidth?: number;
}) {
  const t = useTranslations('studio');
  const [sheet, setSheet] = React.useState(false);
  return (
    <div className={cn('flex min-h-0 flex-1 gap-4 p-0 lg:p-4', className)}>
      {/* Desktop panel */}
      <aside className="sticky top-[72px] hidden h-[calc(100dvh-88px)] shrink-0 flex-col overflow-hidden rounded-lg border border-line bg-surface-1 lg:flex" style={{ width: panelWidth }} aria-label={t('settings')}>
        {header ? <div className="border-b border-line p-3">{header}</div> : null}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 [&>*+*]:mt-3">{panel}</div>
        <div className="border-t border-line p-3">{footer}</div>
      </aside>

      {/* Results */}
      <section className="min-w-0 flex-1 pb-28 lg:pb-0">
        {header ? <div className="sticky top-14 z-20 border-b border-line bg-ink/90 p-3 backdrop-blur lg:hidden">{header}</div> : null}
        {results}
      </section>

      {/* Mobile bottom bar + sheet */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5 backdrop-blur lg:hidden">
        <div className="mb-2 flex items-center gap-2">
          <button type="button" onClick={() => setSheet(true)} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-md bg-surface-2 px-3 t-label text-text" data-testid="open-settings-sheet">
            <SlidersHorizontal className="size-4 shrink-0 text-text-muted" />
            <span className="truncate">{mobileSummary ?? t('settings')}</span>
          </button>
        </div>
        {footer}
      </div>
      <BottomSheet open={sheet} onOpenChange={setSheet} title={t('settings')}>
        <div className="p-3 [&>*+*]:mt-3">{panel}</div>
        <div className="sticky bottom-0 border-t border-line bg-surface-1 p-3">{footer}</div>
      </BottomSheet>
    </div>
  );
}

/** A labelled settings group (surface-2, radius-md). */
export function SettingGroup({ label, hint, action, children, className }: { label?: React.ReactNode; hint?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-md bg-surface-2 p-3', className)}>
      {(label || action) && (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="t-label text-text-muted">{label}</span>
          {action}
        </div>
      )}
      {children}
      {hint ? <p className="mt-2 t-caption text-text-muted">{hint}</p> : null}
    </div>
  );
}

/** Row: label on the start, control on the end. */
export function SettingRow({ label, children, hint }: { label: React.ReactNode; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="min-w-0">
        <div className="t-label text-text">{label}</div>
        {hint ? <div className="t-caption text-text-muted">{hint}</div> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
