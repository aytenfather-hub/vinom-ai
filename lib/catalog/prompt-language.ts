/**
 * Arabic descriptions for models that do not understand Arabic (flag studio.translate_prompt).
 *
 * FLUX and most image/video models were trained on English captions: an Arabic description reaches them as noise and
 * the picture comes out unrelated (December 2026: «كوب قهوة عربية مع تمر» came back as sunflowers, twice). So the
 * description is translated to English in the background, just before the job is sent. The customer keeps seeing
 * what they wrote; the English copy lives only inside the generation (params._tp) and is reused by the reviewer's re-run.
 *
 * Pure helpers here (no server code), so the rules are unit-tested.
 */

/** Arabic script letters (Arabic, Supplement, Extended-A, presentation forms). Digits and punctuation do not count. */
const ARABIC_LETTER = /[\u0620-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;

export const hasArabic = (text: string | null | undefined) => !!text && ARABIC_LETTER.test(text);

/** Translated before the provider call: picture and video models without the catalog's 'arabic' tag. Never audio (the words are the product). */
export function needsTranslation(o: { kind: string; tags?: readonly string[]; prompt: string | null | undefined }): boolean {
  if (o.kind !== 'image' && o.kind !== 'video') return false;
  if (o.tags?.includes('arabic')) return false;
  return hasArabic(o.prompt);
}

/**
 * The text the model gets. A translation is used only if it really is English (no Arabic letters left outside quotes);
 * anything else falls back to the customer's own words (the reviewer still checks the result).
 */
export function providerText(original: string, translated: string | null | undefined): string {
  const t = translated?.trim();
  if (!t) return original;
  const outsideQuotes = t.replace(/"[^"]*"|«[^»]*»|“[^”]*”/g, '');
  return hasArabic(outsideQuotes) ? original : t.slice(0, 2000);
}

/** What the reviewer's verdict means for the customer (flag reviewer.refund_on_fail decides the last two). */
export type ReviewOutcome = 'deliver' | 'rerun' | 'refund';
export function reviewOutcome(o: { failed: boolean; retried: boolean; rerunnable: boolean; canPay: boolean; refundOn: boolean }): ReviewOutcome {
  if (!o.failed) return 'deliver';
  if (!o.retried && o.rerunnable && o.canPay) return 'rerun';
  // rejected twice (or rejected and no second try is possible): never hand over a wrong result
  if (o.refundOn && (o.retried || o.rerunnable)) return 'refund';
  return 'deliver';
}

export const REVIEW_REFUND_MESSAGE = 'The result did not match your description, even after a second try, so we did not deliver it. Your credits were refunded.';
