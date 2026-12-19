/** Lip-sync (Kling Lip-Sync on Replicate): the provider's own limits, checked by the server before any charge. */
// returns a problem message, or null when the files fit
export function lipsyncProblem(v: { sec: number; width?: number; height?: number; bytes: number }, audio: { bytes: number; mime: string }): string | null {
  if (v.sec < 2 || v.sec > 10.05) return 'The video must be 2 to 10 seconds long.';
  if (v.width && v.height && Math.min(v.width, v.height) < 720) return 'Use a video of 720p or more (this one is smaller).';
  if (v.bytes > 100 * 1024 * 1024) return 'The video must be under 100 MB.';
  if (!/^audio\/(mpeg|mp3|wav|x-wav|wave|mp4|m4a|x-m4a|aac)$/.test(audio.mime)) return 'The voice must be an MP3, WAV, M4A or AAC file.';
  if (audio.bytes > 5 * 1024 * 1024) return 'The voice file must be under 5 MB.';
  return null;
}
