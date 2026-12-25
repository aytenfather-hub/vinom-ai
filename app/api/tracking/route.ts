import { NextResponse } from 'next/server';
import { featureOn } from '@/lib/server/gen/agents';

/**
 * Public: is ad/analytics tracking switched on (`ads.tracking`)? Asked only by a visitor who accepted analytics or
 * advertising cookies, once per session, so the switch can stop every tracker at once without a new deploy.
 */
export const dynamic = 'force-dynamic';
export async function GET() {
  const on = await featureOn('ads.tracking').catch(() => false);
  return NextResponse.json({ on }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}
