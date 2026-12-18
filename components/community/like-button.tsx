'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion, AnimatePresence } from 'motion/react';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { useMe, useToggleLike } from '@/lib/api/hooks';
import { ApiClientError } from '@/lib/api/client';
import { usePathname, useRouter } from '@/i18n/navigation';
import { cn, fmtNumber } from '@/lib/utils';
import { spring } from '@/lib/motion';

/**
 * Like toggle for public explore items. Optimistic; signed-out visitors are sent to /login?next=…
 * variant "overlay" sits on media (scrim chip), "button" is a regular secondary button.
 */
export function LikeButton({ id, liked: initialLiked = false, likes: initialLikes, variant = 'overlay', className }: {
  id: string; liked?: boolean; likes: number; variant?: 'overlay' | 'button'; className?: string;
}) {
  const t = useTranslations('explore');
  const locale = useLocale();
  const { data: me, isLoading } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const toggle = useToggleLike();
  const [state, setState] = React.useState({ liked: initialLiked, likes: initialLikes });
  React.useEffect(() => setState({ liked: initialLiked, likes: initialLikes }), [initialLiked, initialLikes]);

  const goLogin = () => router.push(`/login?next=${encodeURIComponent(pathname + window.location.search)}`);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLoading && !me) return goLogin();
    const next = !state.liked;
    const prev = state;
    setState({ liked: next, likes: state.likes + (next ? 1 : -1) });
    toggle.mutate(id, {
      onSuccess: (r) => { if (r.liked !== next) setState({ liked: r.liked, likes: prev.likes + (r.liked === prev.liked ? 0 : r.liked ? 1 : -1) }); },
      onError: (err) => {
        setState(prev);
        if (err instanceof ApiClientError && err.status === 401) goLogin();
        else toast.error(t('likeError'));
      },
    });
  };

  const label = state.liked ? t('unlike') : t('like');
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={state.liked}
      aria-label={label}
      title={label}
      data-testid="explore-like"
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 font-mono text-[12px] tabular-nums transition-colors',
        variant === 'overlay'
          ? 'h-8 rounded-sm bg-scrim px-2 text-bone backdrop-blur-sm hover:bg-ink/80'
          : 'h-10 rounded-md border border-line bg-surface-2 px-3 text-text hover:bg-surface-3',
        className,
      )}
    >
      <span className="relative grid size-4 place-items-center">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={String(state.liked)} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring} className="grid place-items-center">
            <Heart className={cn('size-4', state.liked && 'fill-current')} />
          </motion.span>
        </AnimatePresence>
      </span>
      <span dir="ltr">{fmtNumber(state.likes, locale)}</span>
    </button>
  );
}
