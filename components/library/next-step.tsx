'use client';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api/client';
import { useFeature } from '@/lib/api/catalog';

/** «الخطوة الجاية» (flag `brain.next_step`): what usually comes after your latest result. Rules only, no AI cost. */
export function NextStepStrip() {
  const on = useFeature('brain.next_step');
  const t = useTranslations('app.nextStep');
  const q = useQuery({ queryKey: ['brain', 'next'], queryFn: () => api<{ steps: { id: string; href: string }[] }>('/api/brain/next'), enabled: on, staleTime: 60_000 });
  if (!on || !q.data?.steps.length) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface-1 p-3" data-testid="next-step">
      <span className="inline-flex items-center gap-1.5 t-label text-text"><Sparkles className="size-4 text-ultra" />{t('title')}</span>
      {q.data.steps.map((s) => (
        <Link key={s.id} href={s.href} className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-3 py-1.5 t-caption text-text hover:bg-surface-3" data-testid={`next-${s.id}`}>
          {t(`steps.${s.id}`)}<ArrowRight className="size-3.5 rtl:-scale-x-100" />
        </Link>
      ))}
    </div>
  );
}
