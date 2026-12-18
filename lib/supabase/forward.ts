/**
 * The visitor's browser and IP, passed on to Supabase Auth. Sign-in and token refresh run on our
 * server, so without these Supabase would record the server as the device (Settings → Security).
 */
export function forwardedClientHeaders(h: { get(name: string): string | null }): Record<string, string> {
  const out: Record<string, string> = {};
  const ua = h.get('user-agent');
  const ip = (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? '').trim();
  if (ua) out['user-agent'] = ua.slice(0, 512);
  if (ip && /^[0-9a-fA-F:.]{3,64}$/.test(ip)) out['x-forwarded-for'] = ip;
  return out;
}
