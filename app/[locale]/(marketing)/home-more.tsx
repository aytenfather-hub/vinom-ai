'use server';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from '@/i18n/routing';
import { ModelCard } from '@/components/marketing/model-card';
import { ToolCard } from '@/components/marketing/tool-card';
import { CommunityMasonry } from '@/components/marketing/community-masonry';
import { PricingTeaser } from '@/components/marketing/pricing-teaser';
import { Spark } from '@/components/ui/spark';
import { Marquee } from '@/components/motion/marquee';
import { activeModels } from '@/lib/catalog/models';
import { getTool } from '@/lib/catalog/tools';
import { hiddenTools } from '@/lib/server/ready';
import { modelUnitPrices, toolPrices } from '@/lib/server/display-prices';
import { FIRST_MODELS, TOP_TOOLS } from './home-config';
import { globalGalleryOn, tryIdeaOn } from '@/lib/server/try-idea';

/**
 * The home page's off-screen parts (the rest of the models row, tools, community, pricing), rendered
 * here after the page has loaded, in one request: the first HTML carries only the headings and the first screen.
 */
export async function homeBelowFold(locale: string) {
  const loc = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(loc);
  const t = await getTranslations({ locale: loc, namespace: 'home' });
  const models = activeModels().sort((a, b) => a.order - b.order).slice(FIRST_MODELS);
  const [prices, unit, hidden, tryIdea, global] = await Promise.all([toolPrices(), modelUnitPrices(), hiddenTools(), tryIdeaOn(), globalGalleryOn()]);
  const tools = TOP_TOOLS.filter((s) => !hidden.includes(s)).map((s) => getTool(s)!).filter(Boolean);
  const marquee = t.raw('marquee') as string[];
  return {
    marquee: (
      <Marquee duration={45}>
        {marquee.map((m) => (
          <span key={m} className="flex items-center gap-10 whitespace-nowrap">
            <span className="t-display-m uppercase text-text">{m}</span>
            <Spark className="size-5 text-text-muted" />
          </span>
        ))}
      </Marquee>
    ),
    models: (
      <>
        {models.map((m) => (
          <div key={m.slug} className="w-[260px] shrink-0 snap-start md:w-[300px]"><ModelCard model={m} perUnit={unit[m.slug]} /></div>
        ))}
      </>
    ),
    tools: <>{tools.map((tool) => <ToolCard key={tool.slug} tool={tool} compact cost={prices[tool.slug]} />)}</>,
    community: <CommunityMasonry tryIdea={tryIdea} global={global} />,
    pricing: <PricingTeaser />,
  };
}
