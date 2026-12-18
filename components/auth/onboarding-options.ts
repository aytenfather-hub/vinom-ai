/** Shared between the onboarding UI and POST /api/onboarding (pure data, safe on client + server). */
/** One-time welcome gift (credits). Granted only to confirmed emails not flagged by the sign-up guard. */
export const WELCOME_BONUS = 30;
export const INTERESTS = ['images', 'video', 'ads', 'film', 'music', 'voice', 'arabic', 'social', 'characters', 'design'] as const;
export const USE_CASES = ['creator', 'marketer', 'brand', 'agency', 'filmmaker', 'developer', 'student', 'fun'] as const;
export type Interest = (typeof INTERESTS)[number];
export type UseCase = (typeof USE_CASES)[number];
