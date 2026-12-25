/**
 * Every public page of the site, in one list: sitemap.xml and /llms.txt are both built from it, so a page added here
 * shows up in both by itself. Models, tool categories, blog posts and help articles come from their own catalogs (a new
 * model or article needs no edit here). A new public page (apps, community, contests, MCP…) gets one entry in PAGES;
 * tests/unit/public-pages.test.ts fails if a public route exists in app/ without one, or if llms.txt leaves a page out.
 */
import type { L10n } from '@/lib/types';
import { models, type ModelDef } from '@/lib/catalog/models';
import { TOOL_CATEGORY_ORDER, tools } from '@/lib/catalog/tools';
import { blogPosts } from '@/lib/content/blog';
import { helpArticles } from '@/lib/content/help';
import { LEGAL_PATHS } from '@/config/company';

export type PageGroup = 'start' | 'models' | 'tools' | 'community' | 'learn' | 'help' | 'company' | 'legal';

export interface PublicPage {
  /** path without the language prefix ('' = home) */
  path: string;
  group: PageGroup;
  title: L10n;
  /** one line on what the page is for (llms.txt) */
  about: L10n;
  priority: number;
  lastModified?: string;
  daily?: boolean;
  /** model pages: the model behind it */
  model?: ModelDef;
}

type Entry = Omit<PublicPage, 'model' | 'lastModified'>;
const e = (path: string, group: PageGroup, priority: number, en: string, ar: string, aboutEn: string, aboutAr: string, daily = false): Entry =>
  ({ path, group, priority, title: { en, ar }, about: { en: aboutEn, ar: aboutAr }, daily });

/** The site's own pages. Add a new public page here (with its title and one line on it, in both languages). */
export const PAGES: Entry[] = [
  e('', 'start', 1, 'Home', 'الرئيسية', 'what VINOM AI is and what people make with it', 'ما هو ڤينوم وماذا يصنع الناس به', true),
  e('/pricing', 'start', 0.9, 'Pricing', 'الأسعار', 'plans, credit packs and the price of a typical run on every model', 'الباقات وباقات الرصيد وسعر التشغيل المعتاد لكل موديل'),
  e('/models', 'start', 0.9, 'All models', 'كل الموديلات', 'every image, video and audio model on VINOM with what it is best at', 'كل موديلات الصور والفيديو والصوت وما يُتقنه كل واحد'),
  e('/tools', 'start', 0.9, 'All tools', 'كل الأدوات', 'ready-made tools for video, image, audio and editing', 'أدوات جاهزة للفيديو والصور والصوت والتعديل'),
  e('/explore', 'community', 0.6, 'Explore', 'استكشف', 'work published by the community', 'أعمال نشرها المجتمع', true),
  e('/presets', 'community', 0.6, 'Presets', 'القوالب', 'ready styles and camera moves to start from', 'أنماط وحركات كاميرا جاهزة للبدء منها'),
  e('/creators', 'community', 0.6, 'Creators', 'صنّاع المحتوى', 'the creator programme', 'برنامج صنّاع المحتوى'),
  e('/referral', 'community', 0.6, 'Referral', 'دعوة الأصدقاء', 'invite friends and earn credits', 'ادعُ أصدقاءك واكسب رصيداً'),
  e('/reviews', 'community', 0.5, 'Reviews', 'التقييمات', 'reviews written by real VINOM users, published with their consent after a check', 'تقييمات كتبها مستخدمو ڤينوم الحقيقيون، تُنشر بموافقتهم بعد المراجعة', true),
  e('/blog', 'learn', 0.6, 'Blog', 'المدوّنة', 'guides and ideas for making images, video and audio with AI', 'شروحات وأفكار لصناعة الصور والفيديو والصوت بالذكاء الاصطناعي'),
  e('/changelog', 'learn', 0.6, 'Changelog', 'سجل التحديثات', 'what changed on VINOM and when', 'ما تغيّر في ڤينوم ومتى'),
  e('/help', 'help', 0.6, 'Help centre', 'مركز المساعدة', 'guides and answers', 'شروحات وإجابات'),
  e('/about', 'company', 0.6, 'About', 'من نحن', 'the company behind VINOM AI', 'الشركة التي تدير ڤينوم'),
  e('/contact', 'company', 0.6, 'Contact', 'تواصل معنا', 'how to reach us', 'طرق التواصل معنا'),
  e('/developers', 'company', 0.6, 'Developers', 'المطوّرون', 'the VINOM API', 'واجهة ڤينوم البرمجية'),
  e('/enterprise', 'company', 0.6, 'Enterprise', 'الشركات', 'VINOM for teams and companies', 'ڤينوم للفرق والشركات'),
  e(LEGAL_PATHS.terms, 'legal', 0.6, 'Terms of Service', 'شروط الخدمة', 'the agreement for using VINOM AI', 'اتفاقية استخدام ڤينوم'),
  e(LEGAL_PATHS.refunds, 'legal', 0.6, 'Refund Policy', 'سياسة الاسترداد', 'when and how money is refunded', 'متى وكيف يُسترد المبلغ'),
  e(LEGAL_PATHS.privacy, 'legal', 0.6, 'Privacy Policy', 'سياسة الخصوصية', 'what data we collect and why', 'البيانات التي نجمعها ولماذا'),
  e(LEGAL_PATHS.acceptableUse, 'legal', 0.6, 'Acceptable Use Policy', 'سياسة الاستخدام المقبول', 'what may not be created', 'ما لا يجوز إنشاؤه'),
  e(LEGAL_PATHS.cookies, 'legal', 0.6, 'Cookie Policy', 'سياسة ملفات تعريف الارتباط', 'cookies and how to control them', 'ملفات تعريف الارتباط وكيف تتحكم بها'),
];

const CATEGORY: Record<string, L10n> = {
  video: { en: 'Video tools', ar: 'أدوات الفيديو' },
  image: { en: 'Image tools', ar: 'أدوات الصور' },
  audio: { en: 'Audio and voice tools', ar: 'أدوات الصوت' },
  edit: { en: 'Editing tools', ar: 'أدوات التعديل' },
};

/** Model pages that are public: no internal utilities (scribe, lip-sync, dubbing…) and no retired models. */
export const publicModels = () => models.filter((m) => !m.utility && m.enabled);

/**
 * Every public page, in the order the sitemap lists them. `hidden`: tools that are not ready yet
 * (lib/server/ready hiddenTools()): they are left out of their category's line. `hiddenPaths`: pages that are not
 * ready yet (lib/server/ready hiddenPages()): left out.
 */
export function publicPages(hidden: readonly string[] = [], hiddenPaths: readonly string[] = []): PublicPage[] {
  const shown = (c: string) => tools.filter((x) => x.category === c && !hidden.includes(x.slug));
  return allPages(shown).filter((p) => !hiddenPaths.includes(p.path));
}

function allPages(shown: (c: string) => typeof tools): PublicPage[] {
  return [
    ...PAGES,
    ...TOOL_CATEGORY_ORDER.map((c): PublicPage => ({
      path: `/tools/${c}`, group: 'tools', priority: 0.8, title: CATEGORY[c] ?? { en: c, ar: c },
      about: { en: shown(c).map((x) => x.name.en).join(', '), ar: shown(c).map((x) => x.name.ar).join('، ') },
    })),
    ...publicModels().map((m): PublicPage => ({
      path: `/models/${m.slug}`, group: 'models', priority: 0.7, title: { en: m.name, ar: m.name }, about: m.description, model: m,
    })),
    ...blogPosts.map((p): PublicPage => ({ path: `/blog/${p.slug}`, group: 'learn', priority: 0.6, lastModified: p.date, title: p.title, about: p.excerpt })),
    ...helpArticles.map((a): PublicPage => ({ path: `/help/${a.slug}`, group: 'help', priority: 0.4, title: a.title, about: a.excerpt })),
  ];
}
