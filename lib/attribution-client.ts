'use client';
import { parseAttribution, type Attribution } from './attribution';

/** First touch of this tab, in memory only (see lib/attribution.ts). */
let first: Attribution | null = null;

export function captureAttribution() {
  if (first || typeof window === 'undefined') return;
  first = parseAttribution(location.search, document.referrer, location.hostname, location.pathname);
}

export function currentAttribution(): Attribution | null {
  captureAttribution();
  return first;
}
