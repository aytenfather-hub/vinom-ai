'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { pathPrefix } from '@/i18n/routing';
import { ApiClientError } from '@/lib/api/client';
import { appealHref, type AppealKind } from '@/lib/support/appeal';

const BLOCK_CODES: Record<string, AppealKind> = { prompt_blocked: 'prompt', upload_blocked: 'upload' };

/**
 * Toast action "Ask for a human review" for a moderation block (Terms 12.2 / 14.4). Returns undefined for any other
 * error, so callers can always pass `{ action: appeal(e) }`. Opens /contact with the appeal topic preselected.
 * (Plain navigation, not the next-intl router: this hook is used by studio modules that unit tests import.)
 */
export function useAppealAction() {
  const t = useTranslations('common.appeal');
  const locale = useLocale();
  return React.useCallback((e: unknown, kind?: AppealKind, ref?: string) => {
    const k = kind ?? (e instanceof ApiClientError ? BLOCK_CODES[e.code] : undefined);
    if (!k) return undefined;
    return { label: t('cta'), onClick: () => window.location.assign(`${pathPrefix(locale)}${appealHref(k, ref)}`) };
  }, [t, locale]);
}
