import 'server-only';
import type {
  ApiKey, Asset, AuditEntry, Character, CharacterImage, Comment, Coupon, CreditHold, FeatureFlag, Folder,
  Generation, Invoice, LedgerEntry, Notification, PaymentMethod, Preferences, Profile, Project, ProjectMember,
  Referral, Report, Session, Subscription, SupportTicket, User, Wallet,
} from '@/lib/types';
import { seed } from './seed';

/**
 * Phase-1 in-memory database. Same tables as docs/schema.sql.
 * Lives on globalThis so it survives hot reloads (and is shared by all route handlers in one process).
 * NOTE: on serverless preview deployments the store can reset on a cold start — it re-seeds itself.
 */
export interface DB {
  users: Map<string, User>;
  profiles: Map<string, Profile>; // by userId
  preferences: Map<string, Preferences>; // by userId
  wallets: Map<string, Wallet>; // by userId
  subscriptions: Map<string, Subscription>; // by userId
  ledger: LedgerEntry[];
  holds: Map<string, CreditHold>;
  generations: Map<string, Generation>;
  assets: Map<string, Asset>;
  folders: Map<string, Folder>;
  projects: Map<string, Project>;
  projectMembers: ProjectMember[];
  characters: Map<string, Character>;
  characterImages: CharacterImage[];
  notifications: Notification[];
  invoices: Invoice[];
  paymentMethods: PaymentMethod[];
  apiKeys: Map<string, ApiKey>;
  referrals: Referral[];
  coupons: Map<string, Coupon>;
  sessions: Session[];
  tickets: Map<string, SupportTicket>;
  flags: Map<string, FeatureFlag>;
  audit: AuditEntry[];
  reports: Map<string, Report>;
  comments: Comment[];
  likes: Set<string>; // `${userId}:${generationId}`
  follows: Set<string>; // `${followerId}:${followeeId}`
  blocks: Set<string>; // `${userId}:${blockedId}`
  bannedWords: string[];
  /** admin-editable overrides on top of the static catalogs */
  modelOverrides: Map<string, { enabled?: boolean; perUnit?: number; providerUsdPerUnit?: number; tags?: string[]; order?: number }>;
  presetOverrides: Map<string, Record<string, unknown>>;
  content: { banners: { id: string; title: string; href: string; seed: string; active: boolean }[]; announcements: { id: string; text: string; active: boolean }[] };
  bootedAt: number;
}

const g = globalThis as unknown as { __vinomDb?: DB };

export function getDb(): DB {
  if (!g.__vinomDb) g.__vinomDb = seed();
  return g.__vinomDb;
}

/** Reset the demo database (dev tools / tests). */
export function resetDb() {
  g.__vinomDb = seed();
  return g.__vinomDb;
}

let counter = 0;
export function newId(prefix: string) {
  counter = (counter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export const nowIso = () => new Date().toISOString();
