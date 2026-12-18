import { getLocale, getTranslations } from 'next-intl/server';
import { ChevronDown, FileText, Scale } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { legalContent, legalDocs, type LegalDocId } from '@/lib/content/legal';
import { cn, fmtDate, l10n } from '@/lib/utils';
import { LegalToc } from './legal-toc';

const HREF: Record<LegalDocId, string> = { terms: '/terms', privacy: '/privacy', 'acceptable-use': '/acceptable-use', refunds: '/refunds' };

export async function LegalDocument({ id }: { id: LegalDocId }) {
  const t = await getTranslations('legal');
  const locale = await getLocale();
  const doc = legalContent[id];
  const toc = doc.sections.map((s) => ({ id: s.id, title: l10n(s.title, locale) }));
  return (
    <div className="container-page pb-10 pt-12 md:pt-16">
      <header className="flex max-w-3xl flex-col gap-4">
        <span className="inline-flex items-center gap-2 t-label text-text-muted"><Scale className="size-4" aria-hidden />{t('eyebrow')}</span>
        <h1 className="t-display-l">{l10n(doc.title, locale)}</h1>
        <p className="t-body-l text-text-muted">{l10n(doc.intro, locale)}</p>
        <p className="t-caption text-text-muted">{t('updated', { date: fmtDate(doc.updated, locale, { dateStyle: 'long' }) })}</p>
        <div role="note" className="flex items-start gap-3 rounded-md border border-line bg-surface-2 p-4" data-testid="legal-draft-note">
          <span className="mt-0.5 rounded-[6px] bg-surface-3 px-1.5 py-0.5 text-[11px] font-semibold text-warning">{t('draftBadge')}</span>
          <p className="t-body text-text-muted">{t('draftNote')}</p>
        </div>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <details className="group rounded-md border border-line bg-surface-1 p-4 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between t-label text-text">
              {t('onThisPage')}
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ol className="mt-3 flex flex-col gap-1">
              {toc.map((it, i) => (
                <li key={it.id}><a href={`#${it.id}`} className="flex gap-2 py-1 t-body text-text-muted hover:text-text"><span className="font-mono text-[12px] opacity-60">{String(i + 1).padStart(2, '0')}</span>{it.title}</a></li>
              ))}
            </ol>
          </details>
          <div className="hidden lg:block"><LegalToc items={toc} label={t('onThisPage')} /></div>
        </aside>

        <article className="flex min-w-0 max-w-3xl flex-col gap-10">
          {doc.sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24" aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`} className="mb-3 flex items-baseline gap-3 text-[20px] font-semibold text-text">
                <span className="font-mono text-[13px] text-text-muted">{String(i + 1).padStart(2, '0')}</span>
                {l10n(s.title, locale)}
              </h2>
              <div className="flex flex-col gap-3">
                {s.blocks.map((b, j) =>
                  b.type === 'p' ? (
                    <p key={j} className="t-body-l text-text-muted">{l10n(b.text, locale)}</p>
                  ) : (
                    <ul key={j} className="flex flex-col gap-2 ps-5">
                      {b.items.map((it, k) => <li key={k} className="list-disc t-body-l text-text-muted marker:text-text-muted">{l10n(it, locale)}</li>)}
                    </ul>
                  ),
                )}
              </div>
            </section>
          ))}

          <section className="rounded-lg border border-line bg-surface-1 p-5 md:p-6" aria-labelledby="legal-contact">
            <h2 id="legal-contact" className="text-[17px] font-semibold text-text">{t('questionsTitle')}</h2>
            <p className="mt-1 t-body text-text-muted">{t.rich('questionsBody', { email: () => <a href="mailto:legal@vinomai.com" className="font-semibold text-text underline underline-offset-4" dir="ltr">legal@vinomai.com</a> })}</p>
            <Link href="/contact" className="mt-3 inline-flex t-label text-ember-ink underline-offset-4 hover:underline">{t('contactCta')}</Link>
          </section>

          <nav aria-label={t('related')}>
            <p className="mb-3 t-label text-text">{t('related')}</p>
            <ul className="grid gap-2 sm:grid-cols-3">
              {legalDocs.filter((d) => d !== id).map((d) => (
                <li key={d}>
                  <Link href={HREF[d]} className={cn('flex h-full items-center gap-3 rounded-md border border-line bg-surface-1 p-3 t-label text-text hover:bg-surface-2')}>
                    <FileText className="size-4 shrink-0 text-text-muted" aria-hidden />{l10n(legalContent[d].title, locale)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </article>
      </div>
    </div>
  );
}

export async function legalMetadata(id: LegalDocId, locale: string) {
  const doc = legalContent[id];
  return { title: l10n(doc.title, locale), description: l10n(doc.intro, locale) };
}
