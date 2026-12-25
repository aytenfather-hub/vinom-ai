/**
 * Speaking-voice pitch from raw 16-bit mono samples, by short-time autocorrelation: the median fundamental
 * frequency of the voiced frames, and the gender it reads as. Adult speaking voices: men ~85–170 Hz (energetic Arabic
 * narration runs high), women ~180–260 Hz; between 170 and 180 Hz it is not called. Checked on our 20 library voices. Pure (no I/O), so it is tested on synthetic tones.
 */
export type VoiceGender = 'male' | 'female';
export type VoiceReading = { f0: number | null; voicedSec: number; gender: VoiceGender | null };

export const MALE_MAX_HZ = 170;
export const FEMALE_MIN_HZ = 180;
/** below this much voiced speech the reading is not trusted */
export const MIN_VOICED_SEC = 0.8;

export function genderOfPitch(f0: number | null, voicedSec: number): VoiceGender | null {
  if (f0 == null || voicedSec < MIN_VOICED_SEC) return null;
  if (f0 < MALE_MAX_HZ) return 'male';
  if (f0 > FEMALE_MIN_HZ) return 'female';
  return null;
}

export function pitchStats(samples: Int16Array | Float32Array, sr = 16000, maxSec = 40): VoiceReading {
  const n = Math.min(samples.length, Math.floor(sr * maxSec));
  const x = new Float32Array(n);
  const scale = samples instanceof Int16Array ? 1 / 32768 : 1;
  let sum = 0;
  for (let i = 0; i < n; i++) { x[i] = samples[i] * scale; sum += x[i] * x[i]; }
  const rmsAll = n ? Math.sqrt(sum / n) : 0;
  const win = Math.round(0.04 * sr);
  const hop = Math.round(0.02 * sr);
  const lo = Math.floor(sr / 400);
  const hi = Math.ceil(sr / 70);
  const han = new Float32Array(win);
  for (let i = 0; i < win; i++) han[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (win - 1));
  const fr = new Float32Array(win);
  const f0s: number[] = [];
  for (let s = 0; s + win <= n; s += hop) {
    let e = 0;
    for (let i = 0; i < win; i++) { fr[i] = x[s + i] * han[i]; e += fr[i] * fr[i]; }
    const rms = Math.sqrt(e / win);
    if (rms < Math.max(0.01, rmsAll * 0.5)) continue; // silence and quiet tails
    let best = -Infinity;
    let lag = 0;
    for (let k = lo; k <= hi && k < win; k++) {
      let c = 0;
      for (let i = 0; i + k < win; i++) c += fr[i] * fr[i + k];
      if (c > best) { best = c; lag = k; }
    }
    if (lag && best / e > 0.45) f0s.push(sr / lag);
  }
  if (!f0s.length) return { f0: null, voicedSec: 0, gender: null };
  f0s.sort((a, b) => a - b);
  const f0 = Math.round(f0s[Math.floor(f0s.length / 2)]);
  const voicedSec = Math.round(f0s.length * (hop / sr) * 10) / 10;
  return { f0, voicedSec, gender: genderOfPitch(f0, voicedSec) };
}
