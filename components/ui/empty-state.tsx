import * as React from 'react';
import { cn } from '@/lib/utils';
import { LottieIcon, type LottieName } from './lottie';

export function EmptyState({ title, description, action, icon = 'spark', className }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; icon?: LottieName; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line px-6 py-12 text-center', className)}>
      <LottieIcon name={icon} className="size-16" />
      <div className="text-[16px] font-semibold text-text">{title}</div>
      {description ? <p className="max-w-sm t-body text-text-muted">{description}</p> : null}
      {action}
    </div>
  );
}
