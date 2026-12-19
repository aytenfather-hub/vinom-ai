/** Subtitle cues: grouping speech-to-text words into readable lines, and SRT / WebVTT output. Pure (client + server). */
export type Cue = { start: number; end: number; text: string };
export type SttWord = { text: string; start: number; end: number; type?: string };

const MAX_CHARS = 42; // one comfortable line
const MAX_SEC = 4.5;
const GAP_SEC = 0.8; // a pause this long starts a new cue
const END_PUNCT = /[.!?؟。…]$|[,،;؛]$/;

/** Words (ElevenLabs Scribe `words`, type 'word' | 'spacing' | 'audio_event') → cues. */
export function groupCues(words: SttWord[]): Cue[] {
  const out: Cue[] = [];
  let cur: { start: number; end: number; parts: string[] } | null = null;
  const flush = () => {
    if (cur && cur.parts.length) out.push({ start: round(cur.start), end: round(Math.max(cur.end, cur.start + 0.3)), text: cur.parts.join(' ') });
    cur = null;
  };
  for (const w of words) {
    if (w.type && w.type !== 'word') continue;
    const text = w.text.trim();
    if (!text || !Number.isFinite(w.start) || !Number.isFinite(w.end)) continue;
    if (cur) {
      const c: { start: number; end: number; parts: string[] } = cur;
      const len = c.parts.join(' ').length + 1 + text.length;
      if (w.start - c.end > GAP_SEC || len > MAX_CHARS || w.end - c.start > MAX_SEC) flush();
    }
    if (!cur) cur = { start: w.start, end: w.end, parts: [] };
    const c2: { start: number; end: number; parts: string[] } = cur;
    c2.parts.push(text);
    c2.end = w.end;
    if (END_PUNCT.test(text) && c2.parts.join(' ').length > 12) flush();
  }
  flush();
  return out;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
const pad = (n: number, l = 2) => String(n).padStart(l, '0');
function stamp(sec: number, sep: ',' | '.') {
  const ms = Math.max(0, Math.round(sec * 1000));
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${sep}${pad(ms % 1000, 3)}`;
}

export function toSrt(cues: Cue[]) {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n');
}

export function toVtt(cues: Cue[]) {
  return `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n')}`;
}

/** The cue on screen at time t (cues sorted by start). */
export function cueAt(cues: Cue[], t: number): Cue | undefined {
  return cues.find((c) => t >= c.start && t < c.end);
}

/** Keep cues sane after a user edit: sorted, inside [0, duration], non-empty, end > start. */
export function cleanCues(cues: Cue[], duration = Infinity): Cue[] {
  return cues
    .map((c) => ({ start: Math.max(0, Math.min(c.start, duration)), end: Math.max(0, Math.min(c.end, duration)), text: c.text.replace(/\s+/g, ' ').trim().slice(0, 200) }))
    .filter((c) => c.text && c.end > c.start)
    .sort((a, b) => a.start - b.start)
    .slice(0, 2000);
}
