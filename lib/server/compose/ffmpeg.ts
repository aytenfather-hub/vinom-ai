import { spawn } from 'node:child_process';
import { accessSync, chmodSync, constants, copyFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';

/**
 * Which ffmpeg to run: FFMPEG_PATH if set, else the binary shipped in @ffmpeg-installer (no download at
 * install time, works on shared hosting), else `ffmpeg` on PATH.
 */
let cached: string | undefined;
const tried: string[] = [];
export function ffmpegPath(): string {
  if (cached) return cached;
  const env = process.env.FFMPEG_PATH?.trim();
  if (env) return (cached = env);
  const plat = `${process.platform}-${process.arch}`;
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  // 1) the platform package straight from the app's node_modules (what `next start` runs from)
  const direct = join(process.cwd(), 'node_modules', '@ffmpeg-installer', plat, exe);
  if (existsSync(direct)) return (cached = runnable(direct));
  tried.push(`missing ${direct}`);
  // 2) Node resolution from the app root, then from this file
  for (const base of [join(process.cwd(), 'package.json'), import.meta.url]) {
    try {
      const p = (createRequire(base)('@ffmpeg-installer/ffmpeg') as { path?: string }).path;
      if (p && existsSync(p)) return (cached = runnable(p));
      tried.push(`resolved ${p ?? 'nothing'} from ${base}`);
    } catch (e) {
      tried.push(`${base}: ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`);
    }
  }
  return (cached = 'ffmpeg');
}
/** A deploy can drop the exec bit: then run a private copy from the temp dir. */
function runnable(p: string): string {
  try {
    accessSync(p, constants.X_OK);
    return p;
  } catch {
    try {
      chmodSync(p, 0o755);
      return p;
    } catch {
      const copy = join(tmpdir(), 'vinom-ffmpeg');
      try {
        copyFileSync(p, copy);
        chmodSync(copy, 0o755);
        tried.push(`copied to ${copy}`);
        return copy;
      } catch (e) {
        tried.push(`not executable: ${e instanceof Error ? e.message.slice(0, 120) : String(e)}`);
        return p;
      }
    }
  }
}
/** why the bundled binary was not used (for the self-test) */
export const ffmpegLookup = () => tried.slice(0, 5);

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
export async function probe(file: string): Promise<{ w: number; h: number; sec: number; audio: boolean }> {
  const out = await new Promise<string>((res) => {
    const p = spawn(ffmpegPath(), ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', () => res(''));
    p.on('exit', () => res(err));
  });
  return parseProbe(out);
}

export function parseProbe(text: string): { w: number; h: number; sec: number; audio: boolean } {
  const d = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(text);
  const sec = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
  const v = /Stream #[^\n]*Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/.exec(text);
  return { w: v ? Number(v[1]) : 0, h: v ? Number(v[2]) : 0, sec, audio: /Stream #[^\n]*Audio:/.test(text) };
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
