// Marketing Studio — shared (client + server) types and option lists. No server imports here.

export type AdType = 'tv-spot' | 'ugc' | 'unboxing' | 'hyper-motion' | 'commercial';
export const AD_TYPES: AdType[] = ['tv-spot', 'ugc', 'unboxing', 'hyper-motion', 'commercial'];
export const HOOKS = ['problem', 'claim', 'question', 'beforeAfter', 'reveal', 'testimonial'] as const;
export const SETTINGS = ['studio', 'kitchen', 'street', 'desert', 'office', 'beach', 'majlis', 'gym'] as const;
import { isRealData } from '@/lib/env';

/** Real accounts: one Seedance Lite shot (5 or 10 s, up to 1080p). Demo: the full mock range. */
export const REAL_ADS = isRealData();
export const DURATIONS = (REAL_ADS ? [5, 10] : [5, 10, 15, 20, 30]) as readonly number[];
export const ASPECTS = ['9:16', '1:1', '4:5', '16:9'] as const;
export const RESOLUTIONS = (REAL_ADS ? ['720p', '1080p'] : ['720p', '1080p', '4K']) as readonly ('720p' | '1080p' | '4K')[];
export const LANGUAGES = ['en', 'ar', 'fr', 'es', 'tr', 'hi'] as const;
export const BEATS = ['hook', 'problem', 'demo', 'benefit', 'proof', 'cta', 'custom'] as const;

export type Beat = (typeof BEATS)[number];
export type AdLanguage = (typeof LANGUAGES)[number];

export interface AdBrief {
  mode: 'product' | 'app';
  productName: string;
  description: string;
  adType: AdType;
  /** preset key from HOOKS or free text */
  hook: string;
  setting: string;
  duration: number;
  aspectRatio: string;
  resolution: '720p' | '1080p' | '4K';
  language: AdLanguage;
  productImage: string | null;
  avatarId: string | null;
}

export interface AdScene { id: string; beat: Beat; title?: string; prompt: string; duration: number }
export interface AdElements { headline: string; cta: string; price: string; showHeadline: boolean; showCta: boolean; showPrice: boolean }
export interface ChatMsg { id: string; role: 'user' | 'assistant'; text?: string; key?: string; vars?: Record<string, string | number>; at: string }
export interface AdExport {
  id: string;
  format: 'mp4' | 'mov' | 'gif';
  resolution: '720p' | '1080p' | '4K';
  captions: 'off' | 'burned' | 'srt';
  aspectRatio: string;
  createdAt: string;
  durationMs: number;
  status: 'queued' | 'rendering' | 'done';
  progress: number;
  url?: string;
  poster?: string;
}
export interface MarketingData { brief: AdBrief; scenes: AdScene[]; elements: AdElements; chat: ChatMsg[]; exports: AdExport[] }
export interface MProject {
  id: string;
  name: string;
  kind: 'marketing';
  coverUrl?: string;
  updatedAt: string;
  createdAt: string;
  demo?: boolean;
  data: MarketingData;
}
export interface ScrapedProduct { url: string; host: string; name: string; price: string; currency: string; images: string[]; benefits: string[]; /** real: the photos copied into the user's library, same order as images */ assetIds?: string[] }
export interface AdAnalysis {
  id: string;
  durationSec: number;
  hook: string;
  adType: AdType;
  pacing: { cutsPerSec: number; label: 'fast' | 'medium' | 'slow' };
  beats: { beat: Beat; start: number; end: number }[];
  score: number;
}
export interface Promo { active: boolean; percentOff: number; endsAt: string }

/** Demo presenters for the AVATAR slot (generated, fictional). */
export const PRESENTERS = [
  { id: 'av_layla', name: 'Layla', style: 'warm' },
  { id: 'av_omar', name: 'Omar', style: 'energetic' },
  { id: 'av_noor', name: 'Noor', style: 'calm' },
  { id: 'av_yousef', name: 'Yousef', style: 'expert' },
  { id: 'av_sara', name: 'Sara', style: 'playful' },
  { id: 'av_karim', name: 'Karim', style: 'luxury' },
] as const;

export const defaultBrief = (): AdBrief => ({
  mode: 'product', productName: '', description: '', adType: 'ugc', hook: 'problem', setting: 'studio', duration: 10,
  aspectRatio: '9:16', resolution: '720p', language: 'en', productImage: null, avatarId: null,
});

/** Only the keys the pricing schema 'mstudio.ad' accepts. */
export const adParams = (b: Pick<AdBrief, 'adType' | 'duration' | 'resolution' | 'aspectRatio'>) => ({
  model: 'seedance-1-lite', adType: b.adType, duration: b.duration, resolution: b.resolution, aspectRatio: b.aspectRatio,
});
