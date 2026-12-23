import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Check, Coins, Gauge, KeyRound, Languages, LockKeyhole, Palette, ScrollText, ServerCog, ShieldCheck, UserCheck, Users, Code2, Fingerprint, FileLock2 } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Credits } from '@/components/ui/spark';
import { PageHero, SectionHeading } from '@/components/company/page-hero';
import { FictionalWordmarks } from '@/components/company/wordmarks';
import { ContactForm } from '@/components/company/contact-form';
import { hiddenPages } from '@/lib/server/ready';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'marketing.enterprise' });
  return { title: t('meta.title'), description: t('meta.description'), alternates: alternatesFor(locale, '/enterprise') };
}

const VALUES = [
  { key: 'pool', Icon: Coins },
  { key: 'seats', Icon: Users },
  { key: 'arabic', Icon: Languages },
  { key: 'queue', Icon: Gauge },
  { key: 'brand', Icon: Palette },
  { key: 'api', Icon: Code2 },
] as const;
const SECURITY = [
  { key: 'sso', Icon: KeyRound },
  { key: 'rbac', Icon: UserCheck },
  { key: 'audit', Icon: ScrollText },
  { key: 'residency', Icon: ServerCog },
  { key: 'training', Icon: LockKeyhole },
  { key: 'encryption', Icon: FileLock2 },
  { key: 'consent', Icon: Fingerprint },
  { key: 'dpa', Icon: ShieldCheck },
] as const;
const TIERS = [
  { key: 'growth', credits: '100,000+', discount: 15 },
  { key: 'scale', credits: '500,000+', discount: 25 },
  { key: 'custom', credits: '2,000,000+', discount: null },
] as const;

export default async function EnterprisePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('marketing.enterprise');
  // the public API is not live yet (config/availability READY_PAGES): no API docs link or API card until it is
  const apiLive = !(await hiddenPages()).includes('/developers');
  return (
    <>
      <PageHero eyebrow={t('eyebrow')} title={t('title')} body={t('body')}>
        <Button asChild variant="primary" size="lg"><a href="#contact-sales" data-testid="enterprise-talk">{t('talkToSales')}<ArrowRight className="rtl:-scale-x-100" /></a></Button>
        {apiLive ? <Button asChild variant="secondary" size="lg"><Link href="/developers">{t('apiDocs')}</Link></Button> : null}
      </PageHero>

      <section className="container-page border-y border-line py-10">
        <FictionalWordmarks label={t('logosLabel')} demoLabel={t('logosDemo')} />
      </section>

      <section className="container-page py-16 md:py-20" aria-labelledby="ent-values">
        <SectionHeading id="ent-values" eyebrow={t('values.eyebrow')} title={t('values.title')} body={t('values.body')} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {VALUES.filter((v) => apiLive || v.key !== 'api').map(({ key, Icon }) => (
            <Card key={key} className="flex flex-col gap-3">
              <span className="grid size-10 place-items-center rounded-md bg-surface-2"><Icon className="size-5 text-text" aria-hidden /></span>
              <h3 className="text-[17px] font-semibold text-text">{t(`values.items.${key}.title`)}</h3>
              <p className="t-body text-text-muted">{t(`values.items.${key}.body`)}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-surface-1" aria-labelledby="ent-security">
        <div className="container-page grid gap-10 py-16 md:py-20 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div>
            <SectionHeading id="ent-security" eyebrow={t('security.eyebrow')} title={t('security.title')} body={t('security.body')} className="mb-4" />
            <p className="t-caption text-text-muted">{t('security.note')}</p>
          </div>
          <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {SECURITY.map(({ key, Icon }) => (
              <li key={key} className="flex gap-3">
                <Icon className="mt-0.5 size-5 shrink-0 text-text-muted" aria-hidden />
                <div>
                  <p className="t-label text-text">{t(`security.items.${key}.title`)}</p>
                  <p className="t-body text-text-muted">{t(`security.items.${key}.body`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page py-16 md:py-20" aria-labelledby="ent-pricing">
        <SectionHeading id="ent-pricing" eyebrow={t('pricing.eyebrow')} title={t('pricing.title')} body={t('pricing.body')} />
        <div className="grid gap-3 lg:grid-cols-3">
          {TIERS.map((tier) => (
            <Card key={tier.key} className="flex flex-col gap-5" data-testid={`tier-${tier.key}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[19px] font-semibold text-text">{t(`pricing.tiers.${tier.key}.name`)}</h3>
                  <p className="t-body text-text-muted">{t(`pricing.tiers.${tier.key}.for`)}</p>
                </div>
                {tier.discount ? <span className="shrink-0 rounded-sm bg-surface-3 px-2 py-1 font-mono text-[13px] font-semibold text-success" dir="ltr">−{tier.discount}%</span> : null}
              </div>
              <div>
                <Credits value={tier.credits} className="text-[24px] text-text" sparkClassName="text-ember-ink" />
                <p className="t-caption text-text-muted">{t('pricing.perYear')}</p>
              </div>
              <ul className="flex flex-1 flex-col gap-2">
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="flex gap-2 t-body text-text-muted"><Check className="mt-1 size-4 shrink-0 text-success" aria-hidden />{t(`pricing.tiers.${tier.key}.f${i}`)}</li>
                ))}
              </ul>
              <Button asChild variant="secondary" size="lg" className="w-full"><a href="#contact-sales">{tier.discount ? t('pricing.getQuote') : t('pricing.talk')}</a></Button>
            </Card>
          ))}
        </div>
        <p className="mt-4 t-caption text-text-muted">{t('pricing.footnote')}</p>
      </section>

      <section id="contact-sales" className="scroll-mt-20 border-t border-line" aria-labelledby="ent-contact">
        <div className="container-page grid gap-10 py-16 md:py-20 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div>
            <SectionHeading id="ent-contact" eyebrow={t('contact.eyebrow')} title={t('contact.title')} body={t('contact.body')} />
            <ol className="flex flex-col gap-4">
              {[0, 1, 2].map((i) => (
                <li key={i} className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-[12px] text-text">{i + 1}</span>
                  <p className="t-body text-text-muted">{t(`contact.steps.${i}`)}</p>
                </li>
              ))}
            </ol>
          </div>
          <ContactForm variant="enterprise" />
        </div>
      </section>
    </>
  );
}
