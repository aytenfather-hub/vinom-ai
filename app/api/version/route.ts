import { NextResponse } from 'next/server';

/** Public, no secrets: which commit is running and when it was built (to check a deploy from outside). */
export const dynamic = 'force-dynamic';
export function GET() {
  return NextResponse.json(
    { commit: process.env.VINOM_COMMIT ?? 'unknown', builtAt: process.env.VINOM_BUILT_AT ?? null, branch: 'rebuild-v2' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
