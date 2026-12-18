import { MarketingHeader } from '@/components/layout/marketing-header';
import { Footer } from '@/components/layout/footer';
import { SmoothScroll } from '@/components/motion/smooth-scroll';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SmoothScroll />
      <MarketingHeader />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer />
    </>
  );
}
