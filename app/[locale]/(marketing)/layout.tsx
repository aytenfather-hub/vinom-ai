import { setRequestLocale } from 'next-intl/server';
import { MarketingHeader } from '@/components/layout/marketing-header';
import { Footer } from '@/components/layout/footer';
import { SmoothScroll } from '@/components/motion/smooth-scroll';
import { MotionLayer } from '@/components/motion/motion-layer';
import { SupportMount } from '@/components/support/support-mount';

// Public pages are the same for every visitor (preferences are applied in the browser, the session is read only
// by the few pages that need it): rendered once, cached for 5 minutes (also by the CDN: s-maxage), then refreshed
// in the background. Pages that read the session (explore, profiles) stay per request.
export const revalidate = 300;

export default async function MarketingLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  // layouts render in parallel with the page: without this, next-intl reads the locale from the request headers,
  // which makes every public page dynamic (no static HTML, no CDN cache)
  setRequestLocale((await params).locale);
  return (
    <>
      <SmoothScroll />
      <MotionLayer />
      <MarketingHeader />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer />
      <SupportMount />
    </>
  );
}
