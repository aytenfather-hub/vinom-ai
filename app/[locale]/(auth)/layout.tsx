import { ScopedMessages } from '@/components/providers/scoped-messages';
import { AuthShell } from '@/components/auth/auth-shell';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <ScopedMessages group="auth"><AuthShell>{children}</AuthShell></ScopedMessages>;
}
