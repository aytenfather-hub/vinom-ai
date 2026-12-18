import { ScopedMessages } from '@/components/providers/scoped-messages';

export default function DevLayout({ children }: { children: React.ReactNode }) {
  return <ScopedMessages group="dev">{children}</ScopedMessages>;
}
