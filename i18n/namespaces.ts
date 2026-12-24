// Every UI string lives in messages/{locale}/{namespace}.json.
// Each file's content IS the namespace (no extra wrapper key).
// Add a namespace here AND create both en + ar files.
export const namespaces = [
  'common', 'nav', 'credits', 'auth', 'home', 'marketing', 'pricing', 'models', 'tools', 'explore',
  'presets', 'content', 'legal', 'help', 'app', 'studio', 'image', 'video', 'audio', 'edit',
  'mstudio', 'film', 'characters', 'canvas', 'agent', 'apps', 'assets', 'projects', 'history',
  'notifications', 'profile', 'settings', 'admin', 'dev', 'errors', 'fonts', 'songs', 'editor', 'brand', 'reviews',
] as const;
export type Namespace = (typeof namespaces)[number];
