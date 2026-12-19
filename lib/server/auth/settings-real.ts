import 'server-only';
import type { User as AuthUser } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import type { SettingsSummary } from '@/components/settings/types';
import { recoveryCodesLeft, verifiedTotp } from './mfa';
import { avatarUrl } from './settings-write';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

/** Settings fields stored inside profiles.preferences.settings (set by the settings routes as they move to the database). */
type StoredSettings = Partial<Omit<SettingsSummary, 'twoFactorEnabled' | 'recoveryCodesLeft' | 'hasPassword' | 'deletionRequestedAt' | 'pendingEmail'>>;

const DEFAULTS: Omit<SettingsSummary, 'publicProfile' | 'twoFactorEnabled' | 'recoveryCodesLeft' | 'hasPassword' | 'deletionRequestedAt' | 'pendingEmail'> = {
  avatarUrl: null,
  emailSentAt: null,
  passwordChangedAt: null,
  billing: { name: '', company: '', line1: '', line2: '', city: '', postalCode: '', country: 'SA', vatId: '' },
  region: 'SA',
  dateFormat: 'auto',
  numberFormat: 'auto',
  imageResolution: '1K',
  resultsCount: 2,
  lowCreditAlert: true,
  optOutTraining: false,
  hideFromCommunity: false,
  exportRequestedAt: null,
};

/** GET /api/settings for a real account: 2FA, sign-in methods and deletion from Supabase Auth and the profile row. */
export async function realSettingsSummary(user: AuthUser, profile: ProfileRow, override: { twoFactorEnabled?: boolean } = {}): Promise<SettingsSummary> {
  const prefs = profile.preferences && typeof profile.preferences === 'object' && !Array.isArray(profile.preferences) ? (profile.preferences as { settings?: StoredSettings }) : {};
  const twoFactorEnabled = override.twoFactorEnabled ?? Boolean(verifiedTotp(user));
  return {
    ...DEFAULTS,
    ...(prefs.settings ?? {}),
    billing: { ...DEFAULTS.billing, ...(prefs.settings?.billing ?? {}) },
    publicProfile: profile.is_public,
    pendingEmail: user.new_email || null,
    emailSentAt: user.new_email ? (user.email_change_sent_at ?? null) : null,
    hasPassword: (user.identities ?? []).some((i) => i.provider === 'email'),
    deletionRequestedAt: profile.deletion_requested_at,
    twoFactorEnabled,
    recoveryCodesLeft: twoFactorEnabled ? await recoveryCodesLeft(user.id) : 0,
    avatarUrl: await avatarUrl(profile),
  };
}
