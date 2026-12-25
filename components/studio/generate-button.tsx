'use client';
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';
import { Spark } from '@/components/ui/spark';
import { NumberRoll } from '@/components/ui/number-roll';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import type { Quote } from '@/config/pricing';
import { cn } from '@/lib/utils';
import { usePaymentsLive } from '@/lib/use-payments';

export type GenerateState = 'ready' | 'submitting' | 'insufficient' | 'locked' | 'invalid' | 'signin' | 'busy' | 'maintenance';

/**
 * Signature #2 — the Generate button.
 * - ember pill that "breathes" softly while ready,
 * - spark particles burst from the button on press,
 * - while a job runs it becomes an inner progress bar (same ember) with an ETA countdown,
 * - shows the cost BEFORE pressing: "Generate ✦ 30", updated live from config/pricing.ts,
 * - not enough credits → surface-2 + ember-ink text "Get credits" (opens Top-up).
 */
export function GenerateButton({
  quote, state, onGenerate, onGetCredits, onUpgrade, progress, etaSec, label, className, disabledReason, testId = 'generate-btn', strikeCost, running: runningJobs = 0, busyNote, onBusy,
}: {
  quote: Quote | null;
  state: GenerateState;
  onGenerate: () => void;
  onGetCredits: () => void;
  onUpgrade?: () => void;
  /** 0–100 while the latest job from this studio is running */
  progress?: number | null;
  /** jobs started from this studio that are still running (the plan allows several at once) */
  running?: number;
  etaSec?: number | null;
  label?: string;
  className?: string;
  disabledReason?: string;
  testId?: string;
  /** Display-only "was" price shown struck through next to the real cost (promos). The charge is always the server quote. */
  strikeCost?: number | null;
  /** state 'busy' (the plan's parallel limit is reached): said under the button, and a press says it again instead of doing nothing */
  busyNote?: string;
  onBusy?: () => void;
}) {
  const t = useTranslations('credits');
  // payments off: say what is wrong instead of offering to buy (the dialogs explain the free trial credits)
  const canPay = usePaymentsLive();
  const reduce = useReducedMotionSafe();
  const [bursts, setBursts] = React.useState<number[]>([]);
  const running = typeof progress === 'number' && progress < 100;
  const cost = quote?.total ?? 0;

  const press = () => {
    if (state === 'insufficient') return onGetCredits();
    if (state === 'locked') return onUpgrade?.();
    if (state === 'busy' && busyNote) return onBusy?.();
    if (state !== 'ready') return;
    if (!reduce) setBursts((b) => [...b, Date.now()]);
    onGenerate();
  };

  if (state === 'insufficient') {
    return (
      <button type="button" onClick={press} data-testid={testId} data-state="insufficient" className={cn('flex h-14 w-full items-center justify-center gap-2 rounded-pill border border-line bg-surface-2 t-label text-[15px] font-bold text-ember-ink hover:bg-surface-3', className)}>
        {canPay ? t('getCredits') : t('notEnough')}
        <span className="t-credits inline-flex items-center gap-1 opacity-80" dir="ltr"><Spark className="size-3.5" />{cost}</span>
      </button>
    );
  }
  if (state === 'locked') {
    return (
      <button type="button" onClick={press} data-testid={testId} data-state="locked" className={cn('flex h-14 w-full items-center justify-center gap-2 rounded-pill border border-line bg-surface-2 t-label text-[15px] font-bold text-text hover:bg-surface-3', className)}>
        <Lock className="size-4" />{canPay ? t('upgradeToUse') : t('paidOnly')}
      </button>
    );
  }

  // busy with a note: stays pressable (it explains); every other non-ready state is disabled
  const disabled = state !== 'ready' && !(state === 'busy' && busyNote);
  const button = (
    <div className={cn('relative flex w-full items-center gap-2', className)}>
      <motion.button
        type="button"
        onClick={press}
        disabled={disabled}
        title={disabled ? disabledReason : undefined}
        data-testid={testId}
        data-state={state}
        aria-disabled={state === 'busy' ? true : undefined}
        aria-describedby={state === 'busy' && busyNote ? `${testId}-busy` : undefined}
        data-cost={cost}
        whileTap={reduce || disabled ? undefined : { scale: 0.97 }}
        className={cn(
          'relative isolate flex h-14 flex-1 items-center justify-center gap-2.5 overflow-hidden rounded-pill bg-ember text-on-ember shadow-ember transition-[filter,opacity] disabled:opacity-55',
          !disabled && !running && state !== 'busy' && 'animate-breathe hover:brightness-110',
          state === 'busy' && busyNote && 'opacity-55',
        )}
      >
        {/* inner progress (signature #2c) */}
        <AnimatePresence>
          {running && (
            <motion.span
              key="prog"
              aria-hidden
              className="absolute inset-y-0 start-0 -z-10 bg-[color-mix(in_oklab,var(--on-ember)_18%,transparent)]"
              initial={{ width: '0%' }}
              animate={{ width: `${Math.max(4, progress ?? 0)}%` }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            />
          )}
        </AnimatePresence>
        <span className="text-[15px] font-bold">{state === 'submitting' ? t('generating') : state === 'maintenance' ? t('maintenance') : label ?? t('generate')}</span>
        {state === 'maintenance' ? null : running ? (
          <span className="t-credits rounded-full bg-[color-mix(in_oklab,var(--on-ember)_14%,transparent)] px-2 py-1" dir="ltr">
            {Math.round(progress ?? 0)}%{etaSec ? ` · ${t('eta', { s: etaSec })}` : ''}{runningJobs > 1 ? ` · ×${runningJobs}` : ''}
          </span>
        ) : (
          <span className="t-credits inline-flex items-center gap-1" dir="ltr" aria-label={`${cost} credits`}>
            {strikeCost && strikeCost > cost ? <s className="me-1 opacity-60" data-testid="strike-cost">{strikeCost}</s> : null}
            <Spark className="size-3.5" />
            <NumberRoll value={cost} durationMs={300} />
          </span>
        )}
      </motion.button>
      {/* spark burst (signature #2b) — outside the button so particles are not clipped */}
      <AnimatePresence>
        {bursts.map((id) => (
          <SparkBurst key={id} onDone={() => setBursts((b) => b.filter((x) => x !== id))} />
        ))}
      </AnimatePresence>
      {quote && (
        <Popover>
          <PopoverTrigger className="grid size-10 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('costTitle')} data-testid="cost-breakdown">
            <span className="text-[13px] font-semibold">i</span>
          </PopoverTrigger>
          <PopoverContent side="top" align="end" className="w-64">
            <div className="mb-2 t-label">{t('costTitle')}</div>
            <ul className="flex flex-col gap-1.5">
              {quote.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 t-caption"><span className="text-text-muted">{t(`breakdown.${l.key}` as never)}</span><span className="font-mono" dir="ltr">{l.value}</span></li>
              ))}
              <li className="mt-1 flex justify-between border-t border-line pt-2 t-label"><span>{t('breakdown.total')}</span><span className="t-credits inline-flex items-center gap-1 text-ember-ink" dir="ltr"><Spark className="size-3" />{quote.total}</span></li>
            </ul>
            <p className="mt-2 t-caption text-text-muted">{t('costNote')}</p>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
  if (!(state === 'busy' && busyNote)) return button;
  return (
    <div className="w-full space-y-1.5">
      {button}
      <p id={`${testId}-busy`} className="t-caption text-text-muted" aria-live="polite" data-testid={`${testId}-busy`}>{busyNote}</p>
    </div>
  );
}

function SparkBurst({ onDone }: { onDone: () => void }) {
  const parts = React.useMemo(() => Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
    const d = 40 + Math.random() * 40;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.6, r: Math.random() * 180, s: 0.5 + Math.random() * 0.7 };
  }), []);
  React.useEffect(() => { const t = setTimeout(onDone, 700); return () => clearTimeout(t); }, [onDone]);
  return (
    <span aria-hidden className="pointer-events-none absolute inset-y-0 start-0 end-12 grid place-items-center text-ember">
      {parts.map((p, i) => (
        <motion.span key={i} className="absolute" initial={{ x: 0, y: 0, opacity: 1, scale: p.s, rotate: 0 }} animate={{ x: p.x, y: p.y, opacity: 0, rotate: p.r }} transition={{ duration: 0.65, ease: [0.2, 0.8, 0.2, 1] }}>
          <Spark className="size-3" />
        </motion.span>
      ))}
    </span>
  );
}
