import 'server-only';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runFfmpeg } from '@/lib/server/compose/ffmpeg';
import { pitchStats, type VoiceReading } from '@/lib/catalog/voice-pitch';

export type { VoiceReading };

/**
 * The speaking voice in a media file (video or audio): its median pitch and whether it reads as a man's or a woman's
 * voice. ffmpeg (bundled) decodes the first 40 s to 16 kHz mono; the pitch math is pure (lib/catalog/voice-pitch).
 * Used by dubbing to keep the speaker's gender: before (what the speaker is) and after (what the dub came out as).
 */
export async function readVoice(media: Uint8Array): Promise<VoiceReading> {
  const dir = await mkdtemp(join(tmpdir(), 'vinom-voice-'));
  try {
    const inFile = join(dir, 'in');
    const pcm = join(dir, 'out.raw');
    await writeFile(inFile, media);
    await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-threads', '2', '-i', inFile, '-t', '40', '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', pcm], 60_000);
    const raw = await readFile(pcm);
    const samples = new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 2));
    return pitchStats(samples, 16000);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
