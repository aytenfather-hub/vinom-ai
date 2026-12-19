/**
 * The editor's timeline: clips play one after another, each from its own `in` to `out` (seconds in that clip).
 * Subtitles and text layers live on the output timeline (0 … total), which is also the time in the exported video.
 */
export type ClipSpan = { in: number; out: number };

export const clipLength = (c: ClipSpan) => Math.max(0, c.out - c.in);

/** Where each clip starts on the output timeline, and the total length. */
export function clipStarts(clips: ClipSpan[]): { starts: number[]; total: number } {
  const starts: number[] = [];
  let t = 0;
  for (const c of clips) { starts.push(t); t += clipLength(c); }
  return { starts, total: t };
}

/** Output time → the clip that plays then, and the time inside that clip. Past the end → the last frame of the last clip. */
export function locate(clips: ClipSpan[], t: number): { index: number; local: number } {
  if (!clips.length) return { index: -1, local: 0 };
  const { starts } = clipStarts(clips);
  const at = Math.max(0, t);
  for (let i = 0; i < clips.length; i++) {
    const len = clipLength(clips[i]);
    if (at < starts[i] + len || i === clips.length - 1) return { index: i, local: clips[i].in + Math.min(len, at - starts[i]) };
  }
  return { index: 0, local: clips[0].in };
}

/** Time inside clip `index` → output time. */
export function toOutput(clips: ClipSpan[], index: number, local: number): number {
  const { starts } = clipStarts(clips);
  const c = clips[index];
  if (!c) return 0;
  return starts[index] + Math.min(clipLength(c), Math.max(0, local - c.in));
}

/** Move an item from one place in a list to another (returns a new list). */
export function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}
