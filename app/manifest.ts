import type { MetadataRoute } from 'next';

/** /manifest.webmanifest — the app icons (Android home screen, Chrome) from the official VINOM mark. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'VINOM AI',
    short_name: 'VINOM',
    description: 'AI images, video and audio studio',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0B0A0F',
    theme_color: '#0B0A0F',
    icons: [
      { src: '/favicon.ico', sizes: '16x16 32x32 48x48', type: 'image/x-icon' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-48.png', sizes: '48x48', type: 'image/png' },
      { src: '/icon-96.png', sizes: '96x96', type: 'image/png' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
