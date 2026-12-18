import 'server-only';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { getDb, newId, nowIso } from './db';
import { NextResponse } from 'next/server';
import { getPlan } from '@/config/plans';
import type { User } from '@/lib/types';
import type { BillingAddressForm } from '@/components/settings/schemas';
import type { SettingsSummary, TeamMember } from '@/components/settings/types';

/**
 * Settings-only state that has no column in lib/types yet (Phase 2: columns on users/profiles/preferences + a teams table).
 * Kept next to the in-memory DB and reset whenever the DB is re-seeded (bootedAt changes).
 */
export interface SettingsExtras {
  publicProfile: boolean;
  avatarUrl?: string;
  pendingEmail?: string;
  emailSentAt?: string;
  passwordHash?: string;
  passwordChangedAt?: string;
  deletionRequestedAt?: string;
  totpPending?: string;
  totpSecret?: string;
  recoveryCodeHashes: string[];
  billing: BillingAddressForm;
  region: SettingsSummary['region'];
  dateFormat: SettingsSummary['dateFormat'];
  numberFormat: SettingsSummary['numberFormat'];
  imageResolution: SettingsSummary['imageResolution'];
  resultsCount: number;
  lowCreditAlert: boolean;
  optOutTraining: boolean;
  hideFromCommunity: boolean;
  exportRequestedAt?: string;
  team: TeamMember[];
  teamSeeded: boolean;
  apiKeyHashes: Record<string, string>;
}

const g = globalThis as unknown as { __vinomSettings?: { bootedAt: number; byUser: Map<string, SettingsExtras> } };

function store() {
  const db = getDb();
  if (!g.__vinomSettings || g.__vinomSettings.bootedAt !== db.bootedAt) g.__vinomSettings = { bootedAt: db.bootedAt, byUser: new Map() };
  return g.__vinomSettings.byUser;
}

export function extrasFor(userId: string): SettingsExtras {
  const s = store();
  let x = s.get(userId);
  if (!x) {
    const db = getDb();
    const profile = db.profiles.get(userId);
    x = {
      publicProfile: true,
      recoveryCodeHashes: [],
      billing: userId === 'u_pro'
        ? { name: profile?.displayName ?? '', company: 'Haddad Creative Studio', line1: 'King Fahd Road 1200', line2: 'Office 14', city: 'Riyadh', postalCode: '12211', country: 'SA', vatId: '' }
        : { name: profile?.displayName ?? '', company: '', line1: '', line2: '', city: '', postalCode: '', country: 'SA', vatId: '' },
      region: 'SA',
      dateFormat: 'auto',
      numberFormat: 'auto',
      imageResolution: '1K',
      resultsCount: 2,
      lowCreditAlert: true,
      optOutTraining: false,
      hideFromCommunity: false,
      team: [],
      teamSeeded: false,
      apiKeyHashes: {},
    };
    s.set(userId, x);
  }
  return x;
}

export function summaryFor(user: User): SettingsSummary {
  const x = extrasFor(user.id);
  return {
    publicProfile: x.publicProfile,
    avatarUrl: x.avatarUrl ?? null,
    pendingEmail: x.pendingEmail ?? null,
    emailSentAt: x.emailSentAt ?? null,
    hasPassword: !!x.passwordHash,
    passwordChangedAt: x.passwordChangedAt ?? null,
    deletionRequestedAt: x.deletionRequestedAt ?? null,
    twoFactorEnabled: user.twoFactorEnabled,
    recoveryCodesLeft: x.recoveryCodeHashes.length,
    billing: x.billing,
    region: x.region,
    dateFormat: x.dateFormat,
    numberFormat: x.numberFormat,
    imageResolution: x.imageResolution,
    resultsCount: x.resultsCount,
    lowCreditAlert: x.lowCreditAlert,
    optOutTraining: x.optOutTraining,
    hideFromCommunity: x.hideFromCommunity,
    exportRequestedAt: x.exportRequestedAt ?? null,
  };
}

// ---------------------------------------------------------------- passwords
export function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString('base64url')}.${scryptSync(pw, salt, 32).toString('base64url')}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split('.');
  if (!salt || !hash) return false;
  const a = scryptSync(pw, Buffer.from(salt, 'base64url'), 32);
  const b = Buffer.from(hash, 'base64url');
  return a.length === b.length && timingSafeEqual(a, b);
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// ---------------------------------------------------------------- TOTP (demo)
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret() {
  const bytes = randomBytes(20);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
export function newRecoveryCodes(n = 10) {
  return Array.from({ length: n }, () => {
    const r = randomBytes(5).toString('hex');
    return `${r.slice(0, 5)}-${r.slice(5)}`;
  });
}

// ---------------------------------------------------------------- API keys
export function newApiSecret() {
  return `vnm_live_${randomBytes(24).toString('base64url')}`;
}

// ---------------------------------------------------------------- team
export function teamFor(user: User) {
  const db = getDb();
  const x = extrasFor(user.id);
  const sub = db.subscriptions.get(user.id)!;
  const plan = getPlan(sub.planId);
  if (plan.id === 'business' && !x.teamSeeded) {
    x.teamSeeded = true;
    x.team.push(
      { id: newId('tm'), email: 'mira.studio@example.com', name: 'Mira Studio', role: 'admin', status: 'active', addedAt: new Date(Date.now() - 864e5 * 12).toISOString(), creditsUsed: 640, demo: true },
      { id: newId('tm'), email: 'khalid.vfx@example.com', name: 'Khalid VFX', role: 'member', status: 'active', addedAt: new Date(Date.now() - 864e5 * 6).toISOString(), creditsUsed: 312, demo: true },
      { id: newId('tm'), email: 'designer@example.com', role: 'viewer', status: 'invited', addedAt: new Date(Date.now() - 864e5).toISOString(), creditsUsed: 0, demo: true },
    );
  }
  return { plan, members: x.team, x };
}

export { nowIso, newId };

/** zod failure → 400 with the first issue's translation key as message. */
export function invalid(err: { issues: { message: string; path: PropertyKey[] }[] }) {
  const i = err.issues[0];
  return NextResponse.json({ error: { code: 'invalid', message: i?.message ?? 'invalid', field: i ? i.path.map(String).join('.') : undefined } }, { status: 400 });
}
