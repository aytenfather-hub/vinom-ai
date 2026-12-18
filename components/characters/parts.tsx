'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Check, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Character } from '@/lib/types';

export function CharacterStatus({ c }: { c: Pick<Character, 'status' | 'trainingProgress'> }) {
  const t = useTranslations('characters');
  if (c.status === 'ready') return <Badge variant="success" data-testid="char-status" data-status="ready"><Check className="size-3" />{t('status.ready')}</Badge>;
  if (c.status === 'failed') return <Badge variant="danger" data-testid="char-status" data-status="failed"><AlertTriangle className="size-3" />{t('status.failed')}</Badge>;
  if (c.status === 'training')
    return (
      <Badge variant="neutral" data-testid="char-status" data-status="training">
        <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
        {t('status.training')} <span className="font-mono" dir="ltr">{Math.round(c.trainingProgress)}%</span>
      </Badge>
    );
  return <Badge variant="outline" data-testid="char-status" data-status="draft">{t('status.draft')}</Badge>;
}

/** Downscale an uploaded image file to a JPEG data URL (≤ maxSide px) + its natural size. */
export async function fileToScaledDataUrl(file: File, maxSide = 768): Promise<{ url: string; width: number; height: number }> {
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
  const w = img.naturalWidth, h = img.naturalHeight;
  const k = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { url: canvas.toDataURL('image/jpeg', 0.85), width: w, height: h };
}
