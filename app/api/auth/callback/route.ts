import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { isRealData, siteUrl } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { safePath } from '@/lib/server/auth/links';

const OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'];

/**
 * Where links in auth emails land (confirm signup, reset password, change email).
 * - `?code=` (PKCE, same browser that asked) → exchangeCodeForSession
 * - `?token_hash=&type=` (works on any device) → verifyOtp
 * On success the auth cookies are set and the user continues to `next`.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const base = siteUrl();
  const next = safePath(url.searchParams.get('next'), '/app');
  const prefix = next === '/ar' || next.startsWith('/ar/') ? '/ar' : '';
  const isReset = /\/reset-password$/.test(next);
  const failTo = isReset ? `${prefix}/reset-password?error=expired` : `${prefix}/login?error=link_invalid`;
  if (!isRealData()) return NextResponse.redirect(`${base}${failTo}`);

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  try {
    const sb = await createUserClient();
    let error: unknown = null;
    if (code) ({ error } = await sb.auth.exchangeCodeForSession(code));
    else if (tokenHash && type && OTP_TYPES.includes(type)) ({ error } = await sb.auth.verifyOtp({ type, token_hash: tokenHash }));
    else error = new Error('missing_token');
    if (error) return NextResponse.redirect(`${base}${failTo}`);
    return NextResponse.redirect(`${base}${next}`);
  } catch (e) {
    console.error('[auth/callback]', e instanceof Error ? e.message : e);
    return NextResponse.redirect(`${base}${failTo}`);
  }
}
