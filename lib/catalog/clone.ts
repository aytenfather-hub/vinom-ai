/** Voice clone (ElevenLabs instant voice): the sample limits, checked by the server before any charge. */
export const CLONE_SAMPLE_MAX_BYTES = 10 * 1024 * 1024;

// returns a problem message, or null when the sample fits
export function cloneSampleProblem(a: { bytes: number; mime: string }): string | null {
  if (!/^audio\/(mpeg|mp3|wav|x-wav|wave|mp4|m4a|x-m4a|aac|ogg|webm|flac|x-flac)$/.test(a.mime)) return 'The voice sample must be an MP3, WAV, M4A, AAC, OGG or FLAC file.';
  if (!a.bytes) return 'We could not read this voice sample. Upload it again.';
  if (a.bytes > CLONE_SAMPLE_MAX_BYTES) return 'The voice sample must be under 10 MB.';
  return null;
}
