import 'server-only';
import { randomUUID } from 'node:crypto';
import { R2, r2Config } from './r2';

export interface R2SelfTest { configured: boolean; ok: boolean; steps: { step: string; ok: boolean; ms: number; detail?: string }[]; at: string }

/**
 * R2 connection check: write a tiny file under `_selftest/`, read it back and compare, delete it, confirm it is gone.
 * Reports step names, timings and HTTP status codes only — never a key, a signed link or the account id.
 */
export async function r2SelfTest(env: NodeJS.ProcessEnv = process.env): Promise<R2SelfTest> {
  const at = new Date().toISOString();
  const cfg = r2Config(env);
  if (!cfg) return { configured: false, ok: false, steps: [], at };
  const client = new R2(cfg);
  const key = `_selftest/${randomUUID()}.txt`;
  const body = new TextEncoder().encode(`vinom r2 selftest ${at}`);
  const steps: R2SelfTest['steps'] = [];
  const run = async (step: string, fn: () => Promise<string | void>) => {
    const t = Date.now();
    try {
      const detail = await fn();
      steps.push({ step, ok: true, ms: Date.now() - t, ...(detail ? { detail } : {}) });
      return true;
    } catch (e) {
      steps.push({ step, ok: false, ms: Date.now() - t, detail: e instanceof Error ? e.message.slice(0, 80) : 'error' });
      return false;
    }
  };
  const ok =
    (await run('put', () => client.put(key, body, 'text/plain', { sha256: 'selftest' }))) &&
    (await run('get', async () => {
      const got = await client.get(key);
      if (!got || Buffer.compare(Buffer.from(got), Buffer.from(body)) !== 0) throw new Error('read back differs');
      return `${got.byteLength} bytes, same content`;
    })) &&
    (await run('delete', () => client.remove([key]))) &&
    (await run('gone', async () => { if (await client.head(key)) throw new Error('still there after delete'); }));
  if (!ok) await client.remove([key]).catch(() => undefined); // never leave the test file behind
  return { configured: true, ok, steps, at };
}

export const formatSelfTest = (r: R2SelfTest) =>
  r.configured ? `[r2-selftest] ${r.ok ? 'OK' : 'FAILED'} ${r.steps.map((s) => `${s.step}=${s.ok ? 'ok' : 'FAIL'}(${s.ms}ms${s.detail ? `, ${s.detail}` : ''})`).join(' ')}` : '[r2-selftest] skipped: R2 not configured';
