import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { isRealData, siteUrl } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { safePath } from '@/lib/server/auth/links';
import { grantDailyCredits } from '@/lib/server/auth/credits-real';
import { noteOAuthSignup } from '@/lib/server/auth/signup-guard';
import { metaFromHeaders, recordLegalConsent } from '@/lib/server/billing/evidence';
import type { User } from '@supabase/supabase-js';
import { decodeAttribution, splitSource } from '@/lib/attribution';
import { recordSignupSource } from '@/lib/server/auth/signup-source';
import { makeRecoveryPass, RECOVERY_COOKIE, RECOVERY_MAX_AGE_SEC } from '@/lib/server/auth/recovery-pass';
import { consentAllowsTracking, isFreshSignup } from '@/lib/tracking/ids';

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
  // the sign-up source (OAuth) rides inside `next`; take it out before using `next`
  const { path: next, src } = splitSource(safePath(url.searchParams.get('next'), '/app'));
  const prefix = next === '/ar' || next.startsWith('/ar/') ? '/ar' : '/en';
  const isReset = /\/reset-password$/.test(next);
  const failTo = isReset ? `${prefix}/reset-password?error=expired` : `${prefix}/login?error=link_invalid`;
  if (!isRealData()) return NextResponse.redirect(`${base}${failTo}`);

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  try {
    const sb = await createUserClient();
    let error: unknown = null;
    let userId: string | undefined;
    let oauthUser: User | null = null;
    let signedIn: User | null = null;
    if (code) {
      const r = await sb.auth.exchangeCodeForSession(code);
      ({ error } = r);
      userId = r.data.user?.id;
      oauthUser = r.data.user ?? null;
      signedIn = r.data.user ?? null;
    } else if (tokenHash && type && OTP_TYPES.includes(type)) {
      const r = await sb.auth.verifyOtp({ type, token_hash: tokenHash });
      ({ error } = r);
      userId = r.data.user?.id;
      signedIn = r.data.user ?? null;
    } else error = new Error('missing_token');
    if (error) return NextResponse.redirect(`${base}${failTo}`);
    // Google/Apple create the account on the first sign-in: count it against the daily sign-up limit
    if (oauthUser && oauthUser.app_metadata?.provider !== 'email') {
      await noteOAuthSignup(oauthUser);
      // first sign-in with Google/Apple = sign-up under "By signing up — with Google or email — you agree…":
      // record that acceptance (version, time, IP, user agent). Only for an account created in the last 10 minutes.
      const created = oauthUser.created_at ? Date.parse(oauthUser.created_at) : 0;
      if (created && Date.now() - created <= 10 * 60_000) {
        await recordLegalConsent({ userId: oauthUser.id, source: 'signup_oauth', locale: prefix === '/ar' ? 'ar' : 'en', meta: metaFromHeaders(req.headers) });
        await recordSignupSource(oauthUser.id, oauthUser.app_metadata?.provider === 'apple' ? 'apple' : 'google', decodeAttribution(src));
      }
    }
    if (userId) await grantDailyCredits(userId); // first sign-in of a new account: free credits right away
    const res = NextResponse.redirect(`${base}${next}`);
    // a brand-new account, and the visitor accepted analytics or ads: the next page reports one "sign_up" (no ID inside)
    if (!isReset && isFreshSignup(signedIn) && consentAllowsTracking(req.headers.get('cookie'))) {
      res.cookies.set('vinom_conv', 'signup', { httpOnly: false, secure: true, sameSite: 'lax', path: '/', maxAge: 15 * 60 });
    }
    // an emailed reset link: Supabase marks this session "otp", so the reset route needs its own proof (one hour)
    if (userId && tokenHash && type === 'recovery') {
      res.cookies.set(RECOVERY_COOKIE, makeRecoveryPass(userId), { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/auth/reset', maxAge: RECOVERY_MAX_AGE_SEC });
    }
    return res;
  } catch (e) {
    console.error('[auth/callback]', e instanceof Error ? e.message : e);
    return NextResponse.redirect(`${base}${failTo}`);
  }
}

