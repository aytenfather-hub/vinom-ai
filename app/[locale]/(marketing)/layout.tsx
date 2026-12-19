import { ScopedMessages } from '@/components/providers/scoped-messages';
import { MarketingHeader } from '@/components/layout/marketing-header';
import { Footer } from '@/components/layout/footer';
import { SmoothScroll } from '@/components/motion/smooth-scroll';
import { MotionLayer } from '@/components/motion/motion-layer';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <ScopedMessages group="marketing">
      <SmoothScroll />
      <MotionLayer />
      <MarketingHeader />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer />
    </ScopedMessages>
  );
}
