import type { NextConfig } from 'next';
import { execSync } from 'node:child_process';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

/** Which commit this build is (shown at /api/version so a deploy can be checked from outside). */
function buildCommit(): string {
  try {
    return execSync('git rev-parse --short=12 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return process.env.VINOM_COMMIT || process.env.GITHUB_SHA?.slice(0, 12) || 'unknown';
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: { VINOM_COMMIT: buildCommit(), VINOM_BUILT_AT: new Date().toISOString() },
  reactStrictMode: true,
  // the ffmpeg binary ships inside this package (product-ad compose); load it from node_modules, never bundle it
  serverExternalPackages: ['@ffmpeg-installer/ffmpeg', 'pdfkit', 'fontkit', '@electric-sql/pglite'],
  // The backup's restore test (scripts/db-restore.mjs, a child process) loads PGlite at run time. Nothing in the server
  // bundle imports it, so without this the host's deploy (which ships only traced node_modules) leaves it out.
  outputFileTracingIncludes: {
    '/api/admin/system': ['./scripts/db-restore.mjs', './node_modules/@electric-sql/pglite/package.json', './node_modules/@electric-sql/pglite/dist/**/*'],
  },
  images: { formats: ['image/avif', 'image/webp'] },
  // Some hosts (e.g. Hostinger's build sandbox) block loopback TCP, which Turbopack's default
  // child-process loader runtime (PostCSS) needs. Worker threads work everywhere.
  // public pages refresh every 5 minutes (revalidate: s-maxage=300) and a CDN may serve a stale copy for at most one
  // more minute while it refreshes (stale-while-revalidate=60). It was a day: after a deploy a day-old page could ask
  // for files the deploy removed (blank page). No HTML lives in the CDN longer than ~6 minutes (tests/unit/live-check).
  expireTime: 360,
  experimental: {
    turbopackPluginRuntimeStrategy: 'workerThreads',
    // a page visited in the last minute opens again from the browser's router cache (no server round trip);
    // its data still refreshes in the background through React Query. Back/forward always reuses it.
    staleTimes: { dynamic: 60, static: 300 },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
      {
        // not hashed, but they change rarely: a month fresh, then served while it refreshes in the background
        source: '/:dir(fonts|brand|lottie)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=31536000' }],
      },
      {
        // site icons (fixed names): a day fresh, a week served while it refreshes
        source: '/:file(favicon.ico|icon-48.png|icon-96.png|icon-192.png|icon-512.png|icon-maskable-512.png|apple-touch-icon.png)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        source: '/samples/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
