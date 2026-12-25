/**
 * Customer reviews (owner decision, December 2026). Numbers shown in the interface come from here; the server
 * passes the same numbers to submit_testimonial, which decides the reward inside one database transaction.
 */
export const REVIEW_REWARD = 5; // credits for a written review, once per person
export const REVIEW_REWARD_CAP = 100; // only the first 100 rewards; then reviews go on without credits
export const REVIEW_PROMPT_DAYS = 7; // …and at most once every 7 days (flag reviews.prompt_weekly)
export const REVIEW_PROMPT_EVERY = 5; // the "rate VINOM" window at most once every 5 successful generations
export const REVIEW_MIN_TEXT = 10; // a "written" review: at least this many characters of text
export const REVIEW_MAX_TEXT = 600;
export const REVIEW_PUBLIC_MAX = 6; // cards on the home page
export const REVIEW_FLAG = 'reviews.reward';

/** First name only, as published: the first word of what the customer wrote, at most 20 characters. */
export function firstName(name: string) {
  return (name.trim().split(/\s+/)[0] ?? '').slice(0, 20);
}

/** May the "rate VINOM" window open now? (pure; the database function testimonial_prompt_due_weekly does the same) */
export function reviewPromptAllowed(x: { reviewed: boolean; successes: number; lastCount?: number; lastAt?: number; now: number; weekly: boolean }): boolean {
  if (x.reviewed || x.successes <= 0) return false;
  if (x.lastCount === undefined) return true;
  if (x.successes - x.lastCount < REVIEW_PROMPT_EVERY) return false;
  if (x.weekly && x.lastAt !== undefined && x.now - x.lastAt < REVIEW_PROMPT_DAYS * 86_400_000) return false;
  return true;
}
