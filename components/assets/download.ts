'use client';

/** Trigger browser downloads one after another (demo for "download selected"; Phase 2 → server-side zip). */
export async function downloadSequential(files: { url: string; name: string }[], gapMs = 280) {
  for (const f of files) {
    const a = document.createElement('a');
    a.href = f.url;
    a.download = safeName(f.name, f.url);
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    await new Promise((r) => setTimeout(r, gapMs));
  }
}

function safeName(name: string, url: string) {
  const clean = name.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'vinom';
  if (/\.[a-z0-9]{2,4}$/i.test(clean)) return clean;
  const ext = url.startsWith('data:') ? url.slice(5, url.indexOf(';')).split('/')[1] : url.split('?')[0].split('.').pop();
  return ext && ext.length <= 4 ? `${clean}.${ext}` : clean;
}
