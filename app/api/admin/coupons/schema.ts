import { z } from 'zod';

const planIds = ['free', 'basic', 'pro', 'ultimate', 'business'] as const;
export const couponBody = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/, 'Code: 3–24 letters, digits, - or _'),
  percentOff: z.number().int().min(1).max(100),
  appliesTo: z.union([z.literal('all'), z.array(z.enum(planIds)).min(1)]).default('all'),
  expiresAt: z.string().datetime().nullable().optional(),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional(),
  active: z.boolean().default(true),
  banner: z.boolean().default(false),
});
