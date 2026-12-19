'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, Loader2, PenLine } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/controls';
import { Button } from '@/components/ui/button';
import { api, ApiClientError } from '@/lib/api/client';

type Draft = { caption: string; hashtags: string[] };

/** Writer agent (flag agent.writer): a caption + hashtags for one finished result, Arabic or English. Free. */
export function CaptionDialog({ generationId, open, onOpenChange }: { generationId: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('studio.writer');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [lang, setLang] = React.useState<'ar' | 'en'>(locale === 'ar' ? 'ar' : 'en');
  const write = useMutation({
    mutationFn: (l: 'ar' | 'en') => api<Draft>('/api/writer', { method: 'POST', body: { generationId, lang: l } }),
    onError: (e) => toast.error(e instanceof ApiClientError ? e.message : t('error')),
  });
  React.useEffect(() => { if (open && !write.data && !write.isPending) write.mutate(lang); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = write.data ? `${write.data.caption}\n\n${write.data.hashtags.map((h) => `#${h}`).join(' ')}` : '';
  const copy = async () => { await navigator.clipboard?.writeText(text).catch(() => {}); toast.success(tc('copied')); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" data-testid="caption-dialog">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <Segmented size="sm" value={lang} ariaLabel={t('language')} onChange={(v) => { setLang(v); write.mutate(v); }}
            options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
          <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-28 whitespace-pre-wrap rounded-md bg-surface-2 p-3 t-body text-text" data-testid="caption-text">
            {write.isPending ? <span className="inline-flex items-center gap-2 text-text-muted"><Loader2 className="size-4 animate-spin" />{t('writing')}</span> : text}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => write.mutate(lang)} disabled={write.isPending}><PenLine className="size-4" />{t('again')}</Button>
          <Button size="sm" onClick={copy} disabled={!text}><Copy className="size-4" />{tc('copy')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
