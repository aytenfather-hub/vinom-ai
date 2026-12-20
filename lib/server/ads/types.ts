/** One shot of a product ad, as stored in product_ads.shots (server-written only). */
export interface AdShot {
  /** 1-based position */
  n: number;
  /** short label the user sees («قطع المانجو بالسكين») */
  title: string;
  /** first-frame prompt (Nano Banana 3, product photos as references) */
  framePrompt: string;
  /** motion prompt for image-to-video */
  motionPrompt: string;
  /** which product photos (0-based, of product_asset_ids) appear in the frame */
  products: number[];
  /** trim of the generated clip, seconds */
  from: number;
  to: number;
  status: 'pending' | 'frame' | 'video' | 'done' | 'failed';
  frameGenId?: string;
  videoGenId?: string;
  error?: string;
  /** user deleted it from the plan */
  removed?: boolean;
}

export interface AdMusic { prompt: string; genId?: string; status?: 'pending' | 'running' | 'done' | 'failed'; error?: string }
