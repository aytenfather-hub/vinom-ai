import * as L from 'lucide-react';

/** Map catalog icon names → lucide components (so catalogs stay serializable). */
const map: Record<string, L.LucideIcon> = {
  image: L.Image, wand: L.WandSparkles, package: L.Package, user: L.User, smile: L.Smile, video: L.Video, play: L.Play, film: L.Film,
  scissors: L.Scissors, move: L.Move, mic: L.Mic, megaphone: L.Megaphone, link: L.Link, clapperboard: L.Clapperboard,
  'audio-lines': L.AudioLines, fingerprint: L.Fingerprint, music: L.Music, volume: L.Volume2, languages: L.Languages,
  maximize: L.Maximize, 'monitor-up': L.MonitorUp, eraser: L.Eraser, brush: L.Brush, expand: L.Expand, sun: L.Sun,
  crosshair: L.Crosshair, palette: L.Palette, smartphone: L.Smartphone, archive: L.Archive, layers: L.Layers, bot: L.Bot,
  grid: L.LayoutGrid, workflow: L.Workflow, users: L.Users, sparkles: L.Sparkles, star: L.Star, gift: L.Gift, card: L.CreditCard,
};
export function Icon({ name, className }: { name: string; className?: string }) {
  const C = map[name] ?? L.Sparkles;
  return <C className={className} aria-hidden />;
}

/** Brand glyphs not in lucide (Google, Apple, socials) */
export function GoogleIcon({ className }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} aria-hidden><path fill="currentColor" d="M21.35 11.1h-9.17v2.98h5.24c-.23 1.4-1.68 4.1-5.24 4.1-3.15 0-5.72-2.61-5.72-5.83s2.57-5.83 5.72-5.83c1.79 0 2.99.76 3.68 1.42l2.5-2.41C16.84 4.07 14.73 3 12.18 3 7.13 3 3.05 7.03 3.05 12s4.08 9 9.13 9c5.27 0 8.76-3.7 8.76-8.92 0-.6-.07-1.06-.15-1.48Z" /></svg>);
}
export function AppleIcon({ className }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} aria-hidden><path fill="currentColor" d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.86-.76-1.47.02-2.83.86-3.59 2.17-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.24 2.73 2.2 1.1-.05 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.29-.88-2.3-3.5ZM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.64-1.05 1.68-.92 2.67.97.07 1.96-.49 2.56-1.22Z" /></svg>);
}
export function XIcon({ className }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} aria-hidden><path fill="currentColor" d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.36 5.77L17.75 3Zm-1.08 16.2h1.7L7.4 4.74H5.58l11.09 14.46Z" /></svg>);
}
export function InstagramIcon({ className }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>);
}
export function YoutubeIcon({ className }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} aria-hidden><path fill="currentColor" d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.27 5 12 5 12 5s-6.27 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.76 1.77C5.73 19 12 19 12 19s6.27 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z" /></svg>);
}
export function TiktokIcon({ className }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} aria-hidden><path fill="currentColor" d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.6 2.6 0 0 1-2.59-2.6 2.6 2.6 0 0 1 3.34-2.49V9.66a5.73 5.73 0 0 0-.75-.05A5.66 5.66 0 0 0 4.2 15.3a5.66 5.66 0 0 0 5.66 5.66 5.66 5.66 0 0 0 5.66-5.66V9.01a7.33 7.33 0 0 0 4.28 1.37V7.32a4.3 4.3 0 0 1-3.2-1.5Z" /></svg>);
}
