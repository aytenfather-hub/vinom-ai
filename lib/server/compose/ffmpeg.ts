import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

/**
 * Which ffmpeg to run: FFMPEG_PATH if set, else the binary shipped in @ffmpeg-installer (no download at
 * install time, works on shared hosting), else `ffmpeg` on PATH.
 */
let cached: string | undefined;
export function ffmpegPath(): string {
  if (cached) return cached;
  const env = process.env.FFMPEG_PATH?.trim();
  if (env) return (cached = env);
  try {
    const req = createRequire(import.meta.url);
    const p = (req('@ffmpeg-installer/ffmpeg') as { path?: string }).path;
    if (p) return (cached = p);
  } catch {
    /* not installed for this platform */
  }
  return (cached = 'ffmpeg');
}

export function runFfmpeg(args: string[], timeoutMs = 10 * 60_000): Promise<string> {
  return new Promise((res, rej) => {
    const p = spawn(ffmpegPath(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.on('error', (e) => { clearTimeout(t); rej(e); });
    p.on('exit', (c, sig) => {
      clearTimeout(t);
      if (c === 0) res(err);
      else rej(new Error(`ffmpeg ${sig ?? c}: ${err.slice(-600)}`));
    });
  });
}

/** Width, height and duration of a media file, read from ffmpeg's own banner (no ffprobe needed). */
export async function probe(file: string): Promise<{ w: number; h: number; sec: number }> {
  const out = await new Promise<string>((res) => {
    const p = spawn(ffmpegPath(), ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', () => res(''));
    p.on('exit', () => res(err));
  });
  return parseProbe(out);
}

export function parseProbe(text: string): { w: number; h: number; sec: number } {
  const d = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(text);
  const sec = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
  const v = /Stream #[^\n]*Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/.exec(text);
  return { w: v ? Number(v[1]) : 0, h: v ? Number(v[2]) : 0, sec };
}

export async function ffmpegVersion(): Promise<string | null> {
  try {
    const out = await new Promise<string>((res, rej) => {
      const p = spawn(ffmpegPath(), ['-version'], { stdio: ['ignore', 'pipe', 'ignore'] });
      let s = '';
      p.stdout.on('data', (d) => { s += d; });
      p.on('error', rej);
      p.on('exit', (c) => (c === 0 ? res(s) : rej(new Error(String(c)))));
    });
    return out.split('\n')[0]?.trim() ?? null;
  } catch {
    return null;
  }
}
