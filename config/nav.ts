/** Navigation config. Labels are i18n keys in messages/{locale}/nav.json */
export const appNav = [
  { key: 'explore', href: '/app' },
  { key: 'image', href: '/app/image' },
  { key: 'video', href: '/app/video' },
  { key: 'audio', href: '/app/audio' },
  { key: 'edit', href: '/app/edit' },
  { key: 'marketing', href: '/app/marketing' },
  { key: 'film', href: '/app/film' },
  { key: 'characters', href: '/app/characters' },
  { key: 'canvas', href: '/app/canvas' },
  { key: 'apps', href: '/app/apps' },
] as const;

export const appMore = [
  { key: 'agent', href: '/app/agent', icon: 'bot' },
  { key: 'projects', href: '/app/projects', icon: 'layers' },
  { key: 'history', href: '/app/history', icon: 'clock' },
  { key: 'assets', href: '/app/assets', icon: 'folder' },
  { key: 'notifications', href: '/app/notifications', icon: 'bell' },
  { key: 'settings', href: '/app/settings', icon: 'settings' },
] as const;

export const marketingNav = [
  { key: 'explore', href: '/explore' },
  { key: 'tools', href: '/tools' },
  { key: 'models', href: '/models' },
  { key: 'presets', href: '/presets' },
  { key: 'pricing', href: '/pricing' },
  { key: 'enterprise', href: '/enterprise' },
] as const;

export const footerNav = {
  product: [
    { key: 'imageStudio', href: '/tools/image' },
    { key: 'videoStudio', href: '/tools/video' },
    { key: 'audioStudio', href: '/tools/audio' },
    { key: 'editTools', href: '/tools/edit' },
    { key: 'models', href: '/models' },
    { key: 'presets', href: '/presets' },
    { key: 'pricing', href: '/pricing' },
    { key: 'changelog', href: '/changelog' },
  ],
  community: [
    { key: 'explore', href: '/explore' },
    { key: 'creators', href: '/creators' },
    { key: 'referral', href: '/referral' },
    { key: 'blog', href: '/blog' },
  ],
  company: [
    { key: 'about', href: '/about' },
    { key: 'enterprise', href: '/enterprise' },
    { key: 'developers', href: '/developers' },
    { key: 'contact', href: '/contact' },
    { key: 'help', href: '/help' },
  ],
  legal: [
    { key: 'terms', href: '/legal/terms' },
    { key: 'acceptableUse', href: '/legal/acceptable-use' },
    { key: 'privacy', href: '/legal/privacy' },
    { key: 'cookies', href: '/legal/cookies' },
    { key: 'refunds', href: '/legal/refunds' },
  ],
} as const;

export const settingsNav = [
  'profile', 'account', 'security', 'billing', 'credits', 'defaults', 'notifications', 'language', 'appearance', 'api-keys', 'referrals', 'privacy', 'team', 'brain',
] as const;
export type SettingsSection = (typeof settingsNav)[number];
/** Settings pages not built for real accounts yet: hidden on real sites (shown on demo builds only). */
export const demoOnlySettings: readonly SettingsSection[] = ['team', 'referrals', 'api-keys'];

export const adminNav = [
  'dashboard', 'users', 'sources', 'welcome', 'generations', 'moderation', 'reviews', 'models', 'presets', 'plans', 'payments', 'orders', 'readiness', 'system', 'content', 'flags', 'support', 'audit',
] as const;
