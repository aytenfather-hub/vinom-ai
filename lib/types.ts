// VINOM AI — shared domain types (client + server).
// These mirror docs/schema.sql 1:1 so the move to Supabase/Postgres in Phase 2 is a storage swap.

export type ID = string;
export type ISODate = string;
export type Locale = 'en' | 'ar';
/** Bilingual content field (for catalog/CMS data — UI strings live in messages/*). */
export type L10n = { en: string; ar: string };

export type Role = 'user' | 'admin';
export type PlanId = 'free' | 'basic' | 'pro' | 'ultimate' | 'business';
export type BillingInterval = 'monthly' | 'yearly';

export type MediaKind = 'image' | 'video' | 'audio';
export type ToolCategory = 'image' | 'video' | 'audio' | 'edit';

export interface User {
  id: ID;
  email: string;
  role: Role;
  status: 'active' | 'suspended' | 'banned';
  createdAt: ISODate;
  lastSeenAt: ISODate;
  emailVerified: boolean;
  /** Linked OAuth identities (mock) */
  identities: ('google' | 'apple')[];
  twoFactorEnabled: boolean;
  /** Demo data marker — every seeded row carries it */
  demo?: boolean;
}

export interface Profile {
  userId: ID;
  username: string;
  displayName: string;
  avatarSeed: string;
  bio: string;
  links: { label: string; url: string }[];
  interests: string[];
  followers: number;
  following: number;
  likes: number;
  onboarded: boolean;
  /** Onboarding answer: what the user mainly creates for (optional, additive) */
  useCase?: string;
  /** Uploaded avatar (data URL in Phase 1); falls back to the generated avatar from avatarSeed (settings, additive) */
  avatarUrl?: string;
  /** false = profile hidden from /u/[username] and community (settings, additive; undefined = public) */
  publicProfile?: boolean;
}

export interface Preferences {
  userId: ID;
  locale: Locale;
  theme: 'dark' | 'light' | 'system';
  reduceMotion: boolean;
  timeZone: string;
  currency: 'USD' | 'SAR' | 'AED' | 'EUR';
  defaults: {
    imageModel: string;
    videoModel: string;
    resolution: string;
    aspectRatio: string;
    autoEnhance: boolean;
    soundOn: boolean;
    autoPublish: boolean;
    watermark: boolean;
  };
  notifications: Record<NotificationKind, { email: boolean; inApp: boolean }>;
  lowCreditThreshold: number;
  /** from the welcome questions (or Settings): the app home adapts to it. Unset = 'some'. */
  experience?: 'new' | 'some' | 'pro';
}

export interface Plan {
  id: PlanId;
  name: L10n;
  tagline: L10n;
  priceMonthly: number; // USD
  priceYearly: number; // USD per month when billed yearly
  monthlyCredits: number;
  /** legacy: free credits per day (only while the trial switch is off; no plan sets it now) */
  dailyFreeCredits?: number;
  /** one-time free trial credits after the email is confirmed (Free plan) */
  trialCredits?: number;
  /** days until the trial credits expire */
  trialDays?: number;
  concurrency: number;
  boostSpeed: boolean;
  maxResolution: '720p' | '1080p' | '4K';
  watermark: boolean;
  commercialUse: boolean;
  teamSeats: number;
  popular?: boolean;
}

export interface Subscription {
  id: ID;
  userId: ID;
  planId: PlanId;
  interval: BillingInterval;
  status: 'active' | 'canceled' | 'past_due' | 'trialing';
  currentPeriodEnd: ISODate;
  cancelAtPeriodEnd: boolean;
  createdAt: ISODate;
  /** a paid plan given by an admin, with no Stripe subscription: no charge, ends on currentPeriodEnd */
  granted?: boolean;
  /** internal account (the owner's own): permanent plan, no charge, left out of reports */
  internal?: boolean;
}

export type LedgerKind =
  | 'purchase'
  | 'subscription'
  | 'spend'
  | 'refund'
  | 'referral'
  | 'admin_adjust'
  | 'bonus'
  | 'daily_grant';

export interface LedgerEntry {
  id: ID;
  userId: ID;
  kind: LedgerKind;
  /** signed: negative for spend */
  amount: number;
  /** balance after this entry was applied */
  balanceAfter: number;
  status: 'pending' | 'settled' | 'reversed';
  description: string;
  /** generation id / invoice id / admin id */
  ref?: ID;
  createdAt: ISODate;
}

export interface CreditHold {
  id: ID;
  userId: ID;
  generationId: ID;
  amount: number;
  status: 'held' | 'captured' | 'released';
  createdAt: ISODate;
  settledAt?: ISODate;
}

export interface Wallet {
  userId: ID;
  balance: number;
  /** total currently reserved by running jobs (informational; balance already excludes it) */
  held: number;
  lifetimeSpent: number;
  lastDailyGrant?: ISODate;
  /** part of balance that is free trial credit (spent first); 0/absent = no trial running */
  trialBalance?: number;
  /** when the trial credits expire */
  trialExpiresAt?: ISODate;
}

export type GenerationStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';

export interface MediaOutput {
  id: ID;
  kind: MediaKind;
  url: string;
  thumbUrl?: string;
  width?: number;
  height?: number;
  durationSec?: number;
  hasAudio?: boolean;
}

export interface Generation {
  id: ID;
  userId: ID;
  tool: string; // e.g. 'image.create', 'video.create', 'edit.upscale-image'
  model: string; // model slug
  prompt: string;
  negativePrompt?: string;
  params: Record<string, unknown>;
  cost: number;
  status: GenerationStatus;
  progress: number; // 0..100
  provider: string;
  externalId?: string;
  outputs: MediaOutput[];
  error?: string;
  refunded?: boolean;
  favorite: boolean;
  published: boolean;
  projectId?: ID;
  inputs?: { kind: MediaKind; url: string; label?: string }[];
  etaSec?: number;
  createdAt: ISODate;
  startedAt?: ISODate;
  finishedAt?: ISODate;
  deletedAt?: ISODate;
  demo?: boolean;
}

export interface Asset {
  id: ID;
  userId: ID;
  kind: MediaKind;
  source: 'generation' | 'upload';
  generationId?: ID;
  name: string;
  url: string;
  thumbUrl?: string;
  width?: number;
  height?: number;
  durationSec?: number;
  sizeBytes: number;
  folderId?: ID;
  favorite: boolean;
  trashedAt?: ISODate;
  createdAt: ISODate;
  demo?: boolean;
}

export interface Folder {
  id: ID;
  userId: ID;
  name: string;
  parentId?: ID;
  createdAt: ISODate;
}

export interface Project {
  id: ID;
  userId: ID;
  name: string;
  kind: 'general' | 'marketing' | 'film';
  coverUrl?: string;
  description?: string;
  updatedAt: ISODate;
  createdAt: ISODate;
  data?: Record<string, unknown>;
  demo?: boolean;
}

export interface ProjectMember {
  projectId: ID;
  userId?: ID;
  email: string;
  role: 'owner' | 'editor' | 'viewer';
  status: 'active' | 'invited';
}

export interface Character {
  id: ID;
  userId: ID;
  name: string;
  handle: string; // used with @ in prompts
  description: string;
  status: 'draft' | 'training' | 'ready' | 'failed';
  trainingProgress: number;
  coverUrl: string;
  imageCount: number;
  consentAt?: ISODate;
  createdAt: ISODate;
  demo?: boolean;
}

export interface CharacterImage {
  id: ID;
  characterId: ID;
  url: string;
}

export type NotificationKind =
  | 'generation_done'
  | 'generation_failed'
  | 'low_credits'
  | 'invoice'
  | 'comment_reply'
  | 'product_update'
  | 'follow';
/** Moderation notices (content removed / warning): always delivered, not a preference. */
export type ModerationNoticeKind = 'content_removed' | 'content_warning';

export interface Notification {
  id: ID;
  userId: ID;
  kind: NotificationKind | ModerationNoticeKind;
  title: string;
  body: string;
  href?: string;
  read: boolean;
  createdAt: ISODate;
}

export interface Invoice {
  id: ID;
  userId: ID;
  number: string;
  amountUsd: number;
  description: string;
  status: 'paid' | 'refunded' | 'open' | 'disputed';
  createdAt: ISODate;
}

export interface PaymentMethod {
  id: ID;
  userId: ID;
  brand: 'visa' | 'mastercard' | 'amex' | 'mada' | 'applepay';
  last4: string;
  expMonth: number;
  expYear: number;
  isDefault: boolean;
}

export interface ApiKey {
  id: ID;
  userId: ID;
  name: string;
  prefix: string; // shown: vnm_live_ab12…
  createdAt: ISODate;
  lastUsedAt?: ISODate;
  revokedAt?: ISODate;
  monthlyLimit: number;
  usedThisMonth: number;
}

export interface Referral {
  id: ID;
  referrerId: ID;
  email: string;
  status: 'invited' | 'joined' | 'paid';
  creditsEarned: number;
  createdAt: ISODate;
}

export interface Coupon {
  id: ID;
  code: string;
  percentOff: number;
  appliesTo: PlanId[] | 'all';
  expiresAt?: ISODate;
  maxRedemptions?: number;
  redemptions: number;
  active: boolean;
  banner?: boolean; // show "50% OFF" badge in header
}

export interface Session {
  id: ID;
  userId: ID;
  device: string;
  location: string;
  ip: string;
  current: boolean;
  lastActiveAt: ISODate;
}

export interface SupportTicket {
  id: ID;
  userId: ID;
  subject: string;
  status: 'open' | 'pending' | 'closed';
  priority: 'low' | 'normal' | 'high';
  messages: { from: 'user' | 'staff'; author: string; body: string; at: ISODate }[];
  createdAt: ISODate;
  /** Queue the ticket belongs to (e.g. 'support', 'creators', 'enterprise'). Optional for older rows. */
  category?: string;
  /** Contact email for tickets from signed-out visitors (userId = 'guest'). */
  email?: string;
}

export interface FeatureFlag {
  key: string;
  description: string;
  enabled: boolean;
  rolloutPercent: number;
  updatedAt: ISODate;
}

export interface AuditEntry {
  id: ID;
  adminId: ID;
  action: string;
  target: string;
  details?: string;
  createdAt: ISODate;
}

/** What a user can pick in the Report dialog (AUP categories). Stored as `reports.reason`. */
export const REPORT_REASONS = ['sexual', 'minors', 'non_consensual', 'hate', 'violence', 'illegal', 'copyright', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface Report {
  id: ID;
  /** the reported item; empty for a report on a profile */
  generationId: ID;
  /** the reported account (owner of the item, or the profile) */
  targetUserId?: ID;
  reporterId?: ID;
  /** legacy demo reasons + the AUP reasons users pick today */
  reason: 'nsfw' | 'spam' | 'auto_flag' | ReportReason;
  note?: string;
  /** pending = open; approved = kept (demo); dismissed = no breach; warned = owner warned, item kept; removed; banned (demo) */
  status: 'pending' | 'approved' | 'removed' | 'banned' | 'dismissed' | 'warned';
  createdAt: ISODate;
}

export interface Comment {
  id: ID;
  generationId: ID;
  userId: ID;
  body: string;
  createdAt: ISODate;
}

/** Public explore item (a published generation joined with author profile) */
export interface ExploreItem {
  id: ID;
  kind: MediaKind;
  title: string;
  prompt: string;
  model: string;
  params: Record<string, unknown>;
  url: string;
  thumbUrl?: string;
  width: number;
  height: number;
  durationSec?: number;
  likes: number;
  liked?: boolean;
  author: { username: string; displayName: string; avatarSeed: string };
  createdAt: ISODate;
  demo?: boolean;
}

/** What /api/me returns */
export interface Me {
  user: User;
  profile: Profile;
  preferences: Preferences;
  wallet: Wallet;
  subscription: Subscription;
  plan: Plan;
  unreadNotifications: number;
  activeJobs: number;
  impersonatedBy?: ID;
  /** Active coupon flagged `banner` in /admin/plans → "% OFF" badge on the header Upgrade button */
  promo?: { code: string; percentOff: number } | null;
  /** switches that are off for everyone but on for this account (a test account on staging) */
  flags?: string[];
  /** film switches on for this account, decided by the server with the same checks as its API (config/film-flags.ts) */
  filmFlags?: string[];
}
