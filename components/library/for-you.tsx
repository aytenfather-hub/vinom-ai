'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import {
  AudioLines, BookOpen, Film, GitCompareArrows, Image as ImageIcon, Languages, LayoutGrid, Megaphone, Music, Palette, Scissors, Share2,
  SlidersHorizontal, UserRound, Video, Workflow, type LucideIcon,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useMe } from '@/lib/api/hooks';
import { fadeUp } from '@/lib/motion';
import { DEFAULT_EXPERIENCE, forYouLinks, welcomeShown } from '@/components/auth/welcome-options';
import { useFlags } from '@/lib/api/catalog';
import type { Interest } from '@/components/auth/onboarding-options';

type Item = { key: string; label: string; href: string; icon: LucideIcon };

const PICK_ICON: Record<string, LucideIcon> = {
  guide: BookOpen, apps: LayoutGrid, presets: SlidersHorizontal, image: ImageIcon, canvas: Workflow, compare: GitCompareArrows, edit: Scissors, characters: UserRound,
};
const INTEREST_ICON: Record<Interest, LucideIcon> = {
  images: ImageIcon, video: Video, ads: Megaphone, film: Film, music: Music, voice: AudioLines, arabic: Languages, social: Share2, characters: UserRound, design: Palette,
};

/**
 * App home → «Picked for you»: adapts to the experience level from the welcome questions (or Settings).
 * New: a gentle start (first guide, one-click apps, presets). Pro: power tools. Plus links for the interests they picked.
 */
export function ForYou() {
  const t = useTranslations('app.forYou');
  const { data: me } = useMe();
  const flags = useFlags();
  if (!me || !welcomeShown(flags)) return null;
  const level = me.preferences.experience ?? DEFAULT_EXPERIENCE;
  const links = forYouLinks(level, me.profile.interests ?? []);
  if (!links.length) return null;
  const items: Item[] = links.map((l) => ({
    key: l.key, href: l.href, label: t(`items.${l.key}`), icon: l.interest ? INTEREST_ICON[l.interest] : PICK_ICON[l.key],
  }));
  return (
    <motion.section variants={fadeUp} initial="hidden" animate="show" aria-labelledby="for-you" data-testid="for-you" data-level={level}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="for-you" className="t-title text-text">{level === 'new' ? t('new') : level === 'pro' ? t('pro') : t('title')}</h2>
        <Link href="/app/settings/appearance" className="t-caption text-text-muted underline-offset-4 hover:text-text hover:underline">{t('change')}</Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map(({ key, href, label, icon: I }) => (
          <Link key={key} href={href} data-testid={`for-you-${key}`}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface-1 px-3 t-label text-text transition-colors hover:bg-surface-2 [&_svg]:size-4">
            <I className="text-text-muted" />{label}
          </Link>
        ))}
      </div>
    </motion.section>
  );
}
