import type { ApiKey, Invoice, PaymentMethod, Referral, Session } from '@/lib/types';
import type { BillingAddressForm, DATE_FORMATS, IMAGE_RESOLUTIONS, NUMBER_FORMATS, REGIONS, TEAM_ROLES } from './schemas';

/** GET /api/settings — settings-only fields (secrets never included). */
export interface SettingsSummary {
  publicProfile: boolean;
  avatarUrl: string | null;
  pendingEmail: string | null;
  emailSentAt: string | null;
  hasPassword: boolean;
  passwordChangedAt: string | null;
  deletionRequestedAt: string | null;
  twoFactorEnabled: boolean;
  recoveryCodesLeft: number;
  billing: BillingAddressForm;
  region: (typeof REGIONS)[number];
  dateFormat: (typeof DATE_FORMATS)[number];
  numberFormat: (typeof NUMBER_FORMATS)[number];
  imageResolution: (typeof IMAGE_RESOLUTIONS)[number];
  resultsCount: number;
  lowCreditAlert: boolean;
  optOutTraining: boolean;
  hideFromCommunity: boolean;
  exportRequestedAt: string | null;
}

export interface TeamMember {
  id: string;
  email: string;
  name?: string;
  role: (typeof TEAM_ROLES)[number];
  status: 'active' | 'invited';
  addedAt: string;
  creditsUsed: number;
  demo?: boolean;
}

export interface BillingData {
  invoices: Invoice[];
  paymentMethods: PaymentMethod[];
}

export interface UsageData {
  days: number;
  total: number;
  generations: number;
  refunded: number;
  byTool: { key: string; credits: number; count: number }[];
  byModel: { key: string; name: string; credits: number; count: number }[];
  byDay: { date: string; credits: number }[];
}

export type PublicApiKey = Omit<ApiKey, 'userId'>;
export type PublicSession = Omit<Session, 'userId'>;

export interface ReferralData {
  code: string;
  link: string;
  rewardPerPaid: number;
  items: Referral[];
  stats: { invited: number; joined: number; converted: number; earned: number };
}

export interface TeamData {
  allowed: boolean;
  seats: number;
  members: TeamMember[];
  owner?: { email: string; name: string };
  pool?: { balance: number; usedThisMonth: number };
}

export interface BlockedUser {
  userId: string;
  username: string;
  displayName: string;
  avatarSeed: string;
}
