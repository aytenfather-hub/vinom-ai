import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Braces, Coins, KeyRound, Webhook } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageHero } from '@/components/company/page-hero';
import { CodeBlock } from '@/components/company/code-block';
import { LegalToc } from '@/components/company/legal-toc';
import { API_BASE, authSamples, createResponse, createSamples, creditsSamples, getResponse, getSamples, rateLimitSamples, webhookSamples } from '@/components/company/api-samples';
import { cn, l10n } from '@/lib/utils';
import { getPlan } from '@/config/plans';
import { hiddenPages } from '@/lib/server/ready';
import { notFound } from 'next/navigation';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'marketing.developers' });
  return { title: t('meta.title'), description: t('meta.description') };
}

const SECTIONS = ['auth', 'create', 'get', 'webhooks', 'credits', 'limits', 'errors'] as const;
const PARAMS = [
  { name: 'tool', type: 'string', required: true },
  { name: 'model', type: 'string', required: false },
  { name: 'prompt', type: 'string', required: true },
  { name: 'params', type: 'object', required: false },
  { name: 'inputs', type: '{ url | ref, kind }[] | string[]', required: false },
  { name: 'webhook_url', type: 'string', required: false },
] as const;
const LIMITS = [
  { plan: 'basic', rpm: 60, jobs: 2 },
  { plan: 'pro', rpm: 120, jobs: 4 },
  { plan: 'ultimate', rpm: 300, jobs: 8 },
  { plan: 'business', rpm: 600, jobs: 16 },
] as const;
const ERRORS = [
  { status: 400, code: 'invalid_request' },
  { status: 401, code: 'unauthorized' },
  { status: 402, code: 'insufficient_credits' },
  { status: 404, code: 'not_found' },
  { status: 422, code: 'content_blocked' },
  { status: 429, code: 'rate_limited' },
  { status: 500, code: 'internal' },
] as const;

function Method({ m }: { m: 'GET' | 'POST' }) {
  return <Badge variant={m === 'POST' ? 'pro' : 'success'} className="font-mono">{m}</Badge>;
}
function Endpoint({ m, path }: { m: 'GET' | 'POST'; path: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-line bg-surface-2 px-3 py-2" dir="ltr">
      <Method m={m} />
      <code className="truncate font-mono text-[13px] text-text">{path}</code>
    </div>
  );
}
const th = 'border-b border-line px-3 py-2 text-start t-label text-text-muted';
const td = 'border-b border-line px-3 py-2.5 t-body align-top';

export default async function DevelopersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  // not live yet (config/availability READY_PAGES): no page until its flag is on
  if ((await hiddenPages()).includes('/developers')) notFound();
  const t = await getTranslations('marketing.developers');
  const toc = SECTIONS.map((id) => ({ id, title: t(`nav.${id}`) }));
  return (
    <>
      <PageHero eyebrow={t('eyebrow')} title={t('title')} body={t('body')}>
        <Button asChild variant="primary" size="lg"><Link href="/app/settings/api-keys" data-testid="dev-get-key"><KeyRound />{t('getKey')}</Link></Button>
        <Button asChild variant="secondary" size="lg"><a href="#auth">{t('readDocs')}</a></Button>
      </PageHero>

      <section className="container-page" aria-label={t('highlightsLabel')}>
        <ul className="grid gap-3 md:grid-cols-3">
          {([['rest', Braces], ['credits', Coins], ['webhooks', Webhook]] as const).map(([k, Icon]) => (
            <li key={k} className="flex gap-3 rounded-lg border border-line bg-surface-1 p-5">
              <Icon className="mt-0.5 size-5 shrink-0 text-text-muted" aria-hidden />
              <div>
                <p className="t-label text-text">{t(`highlights.${k}.title`)}</p>
                <p className="t-body text-text-muted">{t(`highlights.${k}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>
        <div role="note" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-dashed border-line px-4 py-3 t-body text-text-muted">
          <span className="rounded-[6px] bg-surface-3 px-1.5 py-0.5 text-[11px] font-semibold text-warning">{t('mockBadge')}</span>
          {t('mockNote')}
          <span className="font-mono text-[12px] text-text" dir="ltr">{API_BASE}</span>
        </div>
      </section>

      <div id="docs" className="container-page mt-14 grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start"><LegalToc items={toc} label={t('docsNav')} /></aside>
        <div className="flex min-w-0 flex-col gap-16">
          <DocSection id="auth" title={t('nav.auth')}>
            <p className="t-body-l text-text-muted">{t('auth.p1')}</p>
            <p className="t-body-l text-text-muted">{t.rich('auth.p2', { link: (c) => <Link href="/app/settings/api-keys" className="font-semibold text-text underline underline-offset-4">{c}</Link> })}</p>
            <CodeBlock samples={authSamples} title="GET /v1/credits" />
            <p className="t-caption text-text-muted">{t('auth.warn')}</p>
          </DocSection>

          <DocSection id="create" title={t('nav.create')}>
            <Endpoint m="POST" path="/v1/generations" />
            <p className="t-body-l text-text-muted">{t('create.p1')}</p>
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-[520px] border-collapse">
                <caption className="sr-only">{t('create.paramsCaption')}</caption>
                <thead className="bg-surface-2"><tr><th scope="col" className={th}>{t('table.param')}</th><th scope="col" className={th}>{t('table.type')}</th><th scope="col" className={th}>{t('table.description')}</th></tr></thead>
                <tbody>
                  {PARAMS.map((p) => (
                    <tr key={p.name}>
                      <td className={td}><code className="font-mono text-[13px] text-text" dir="ltr">{p.name}</code>{p.required ? <span className="ms-2 t-caption text-warning">{t('table.required')}</span> : null}</td>
                      <td className={cn(td, 'font-mono text-[13px] text-text-muted')} dir="ltr">{p.type}</td>
                      <td className={cn(td, 'text-text-muted')}>{t(`create.params.${p.name}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <CodeBlock samples={createSamples} title="POST /v1/generations" />
            <CodeBlock samples={createResponse} />
            <p className="t-body text-text-muted">{t('create.p2')}</p>
          </DocSection>

          <DocSection id="get" title={t('nav.get')}>
            <Endpoint m="GET" path="/v1/generations/{id}" />
            <p className="t-body-l text-text-muted">{t('get.p1')}</p>
            <ul className="flex flex-wrap gap-2" aria-label={t('get.statusesLabel')}>
              {['queued', 'running', 'succeeded', 'failed', 'canceled'].map((s) => <li key={s}><code className="rounded-sm bg-surface-2 px-2 py-1 font-mono text-[12px] text-text" dir="ltr">{s}</code></li>)}
            </ul>
            <CodeBlock samples={getSamples} title="GET /v1/generations/{id}" />
            <CodeBlock samples={getResponse} />
          </DocSection>

          <DocSection id="webhooks" title={t('nav.webhooks')}>
            <p className="t-body-l text-text-muted">{t('webhooks.p1')}</p>
            <ul className="flex flex-col gap-2">
              {['generation.succeeded', 'generation.failed', 'credits.low'].map((e) => (
                <li key={e} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <code className="font-mono text-[13px] text-text" dir="ltr">{e}</code>
                  <span className="t-body text-text-muted">{t(`webhooks.events.${e.replace('.', '_')}`)}</span>
                </li>
              ))}
            </ul>
            <CodeBlock samples={webhookSamples} />
            <p className="t-body text-text-muted">{t('webhooks.p2')}</p>
          </DocSection>

          <DocSection id="credits" title={t('nav.credits')}>
            <Endpoint m="GET" path="/v1/credits" />
            <p className="t-body-l text-text-muted">{t('credits.p1')}</p>
            <ul className="flex flex-col gap-2 ps-5">
              {[0, 1, 2].map((i) => <li key={i} className="list-disc t-body text-text-muted">{t(`credits.points.${i}`)}</li>)}
            </ul>
            <CodeBlock samples={creditsSamples} />
          </DocSection>

          <DocSection id="limits" title={t('nav.limits')}>
            <p className="t-body-l text-text-muted">{t('limits.p1')}</p>
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-[420px] border-collapse">
                <caption className="sr-only">{t('limits.caption')}</caption>
                <thead className="bg-surface-2"><tr><th scope="col" className={th}>{t('table.plan')}</th><th scope="col" className={th}>{t('table.rpm')}</th><th scope="col" className={th}>{t('table.jobs')}</th></tr></thead>
                <tbody>
                  {LIMITS.map((l) => (
                    <tr key={l.plan}>
                      <td className={cn(td, 'text-text')}>{l10n(getPlan(l.plan).name, locale)}</td>
                      <td className={cn(td, 'font-mono text-text-muted')}>{l.rpm}</td>
                      <td className={cn(td, 'font-mono text-text-muted')}>{l.jobs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="t-body text-text-muted">{t('limits.p2')}</p>
            <CodeBlock samples={rateLimitSamples} />
          </DocSection>

          <DocSection id="errors" title={t('nav.errors')}>
            <p className="t-body-l text-text-muted">{t('errors.p1')}</p>
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-[480px] border-collapse">
                <caption className="sr-only">{t('errors.caption')}</caption>
                <thead className="bg-surface-2"><tr><th scope="col" className={th}>{t('table.status')}</th><th scope="col" className={th}>{t('table.code')}</th><th scope="col" className={th}>{t('table.meaning')}</th></tr></thead>
                <tbody>
                  {ERRORS.map((e) => (
                    <tr key={e.code}>
                      <td className={cn(td, 'font-mono text-text')}>{e.status}</td>
                      <td className={td}><code className="font-mono text-[13px] text-text" dir="ltr">{e.code}</code></td>
                      <td className={cn(td, 'text-text-muted')}>{t(`errors.codes.${e.code}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DocSection>

          <section className="flex flex-col items-start gap-4 rounded-lg border border-line bg-surface-1 p-6 md:flex-row md:items-center md:justify-between md:p-8">
            <div>
              <h2 className="t-display-m">{t('cta.title')}</h2>
              <p className="mt-1 t-body-l text-text-muted">{t('cta.body')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="bone" size="lg"><Link href="/app/settings/api-keys">{t('getKey')}</Link></Button>
              <Button asChild variant="secondary" size="lg"><Link href="/enterprise">{t('cta.sales')}</Link></Button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function DocSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-4" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="t-display-m">{title}</h2>
      {children}
    </section>
  );
}
