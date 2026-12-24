'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AtSign, Check, ExternalLink, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/controls';
import { useMe } from '@/lib/api/hooks';
import { useSettings, useUpdateProfile, useUsernameCheck } from '@/lib/api/settings';
import { profileSchema, usernameSchema, type ProfileForm } from './schemas';
import { MyReviewCard } from '@/components/reviews/my-review-card';
import { SaveBar, SectionHeader, SectionSkeleton, SettingRow, SettingsCard, useErrorText, useSaver, useSettingsForm, useToastError, useUnsavedGuard } from './kit';

function useDebounced<T>(v: T, ms = 400) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => { const id = setTimeout(() => setD(v), ms); return () => clearTimeout(id); }, [v, ms]);
  return d;
}

/** Resize + center-crop an image file to a 256px JPEG data URL. */
async function toAvatarDataUrl(file: File): Promise<string> {
  const src = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.86);
}

export function ProfileSection() {
  const t = useTranslations('settings');
  const err = useErrorText();
  const toastError = useToastError();
  const save = useSaver();
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const update = useUpdateProfile();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = React.useState(false);

  const source = React.useMemo<ProfileForm | undefined>(() => (me && settings ? {
    displayName: me.profile.displayName, username: me.profile.username, bio: me.profile.bio, links: me.profile.links, publicProfile: settings.publicProfile,
  } : undefined), [me, settings]);
  const form = useSettingsForm<ProfileForm>(source, profileSchema);
  const guard = useUnsavedGuard(form.dirty);

  const uname = (form.values?.username ?? '').trim().toLowerCase();
  const debounced = useDebounced(uname);
  const localOk = usernameSchema.safeParse(debounced).success;
  const changed = !!me && debounced !== me.profile.username;
  const check = useUsernameCheck(debounced, localOk && changed);
  const settling = uname !== debounced || check.isFetching;

  if (!me || !settings || !form.values) return <><SectionHeader title={t('nav.profile')} description={t('profile.subtitle')} /><SectionSkeleton /></>;
  const v = form.values;

  const onSave = async () => {
    const data = form.validate();
    if (!data) return;
    if (changed && check.data && !check.data.available) { form.setFieldError('username', check.data.reason ?? 'usernameTaken'); return; }
    const r = await save(() => update.mutateAsync(data), { success: t('profile.saved'), onFieldError: form.setFieldError });
    if (r) form.commit({ ...data, username: r.profile.username });
  };

  const onAvatar = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { toast.error(err('avatarType')); return; }
    if (file.size > 8 * 1024 * 1024) { toast.error(err('avatarLarge')); return; }
    setAvatarBusy(true);
    try {
      const dataUrl = await toAvatarDataUrl(file);
      await update.mutateAsync({ avatar: dataUrl });
      toast.success(t('profile.avatarSaved'));
    } catch (e) {
      toastError(e);
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const removeAvatar = async () => {
    setAvatarBusy(true);
    try { await update.mutateAsync({ avatar: null }); toast.success(t('profile.avatarRemoved')); } catch (e) { toastError(e); } finally { setAvatarBusy(false); }
  };

  const usernameStatus = (() => {
    if (form.errors.username) return <span className="text-danger">{err(form.errors.username)}</span>;
    if (!uname || uname === me.profile.username) return <span>{t('profile.usernameHint')}</span>;
    const local = usernameSchema.safeParse(uname);
    if (!local.success) return <span className="text-danger">{err(local.error.issues[0]?.message)}</span>;
    if (settling) return <span className="inline-flex items-center gap-1"><Loader2 className="size-3 animate-spin" />{t('profile.checking')}</span>;
    if (check.data?.available) return <span className="inline-flex items-center gap-1 text-success" data-testid="username-available"><Check className="size-3.5" />{t('profile.available')}</span>;
    if (check.data) return (
      <span className="inline-flex flex-wrap items-center gap-1 text-danger" data-testid="username-taken">
        <X className="size-3.5" />{err(check.data.reason)}
        {check.data.suggestion ? <button type="button" className="text-text underline underline-offset-2" onClick={() => form.set('username', check.data!.suggestion!)}>{t('profile.trySuggestion', { name: check.data.suggestion })}</button> : null}
      </span>
    );
    return null;
  })();

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader
        title={t('nav.profile')}
        description={t('profile.subtitle')}
        actions={<Button asChild variant="outline" size="sm"><Link href={`/u/${me.profile.username}`} data-testid="view-public-profile"><ExternalLink className="rtl:-scale-x-100" />{t('profile.viewPublic')}</Link></Button>}
      />

      <SettingsCard title={t('profile.avatar')} description={t('profile.avatarHint')}>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar seed={me.profile.avatarSeed} name={me.profile.displayName} src={settings.avatarUrl ?? undefined} size={72} className="ring-1 ring-line" />
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onAvatar(e.target.files?.[0])} data-testid="avatar-input" />
            <Button size="sm" onClick={() => fileRef.current?.click()} disabled={avatarBusy} data-testid="avatar-upload">
              {avatarBusy ? <Loader2 className="animate-spin" /> : <Upload />}{t('profile.upload')}
            </Button>
            {settings.avatarUrl ? <Button size="sm" variant="ghost" onClick={removeAvatar} disabled={avatarBusy} data-testid="avatar-remove"><Trash2 />{t('profile.remove')}</Button> : <span className="self-center t-caption text-text-muted">{t('profile.generated')}</span>}
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title={t('profile.details')}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t('profile.displayName')} htmlFor="pf-name" error={err(form.errors.displayName)}>
            <Input id="pf-name" value={v.displayName} maxLength={50} onChange={(e) => form.set('displayName', e.target.value)} aria-invalid={!!form.errors.displayName} data-testid="profile-name" />
          </Field>
          <Field label={t('profile.username')} htmlFor="pf-username">
            <div className="relative">
              <AtSign className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
              <Input id="pf-username" dir="ltr" value={v.username} maxLength={24} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="ps-9 text-start" onChange={(e) => form.set('username', e.target.value.toLowerCase().replace(/\s/g, ''))} aria-invalid={!!form.errors.username} aria-describedby="pf-username-status" data-testid="profile-username" />
            </div>
            <p id="pf-username-status" className="min-h-5 t-caption text-text-muted" aria-live="polite">{usernameStatus}</p>
          </Field>
          <Field label={t('profile.bio')} htmlFor="pf-bio" className="md:col-span-2" error={err(form.errors.bio)} hint={<span className="font-mono" dir="ltr">{v.bio.length}/160</span>}>
            <Textarea id="pf-bio" rows={3} value={v.bio} maxLength={200} onChange={(e) => form.set('bio', e.target.value)} placeholder={t('profile.bioPlaceholder')} data-testid="profile-bio" />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title={t('profile.links')} description={t('profile.linksHint')}>
        <div className="flex flex-col gap-3">
          {v.links.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[180px_1fr_auto]">
              <Input aria-label={t('profile.linkLabel')} placeholder={t('profile.linkLabel')} value={l.label} maxLength={30} className="max-sm:col-span-1" onChange={(e) => form.set('links', v.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} aria-invalid={!!form.errors[`links.${i}.label`]} />
              <Input aria-label={t('profile.linkUrl')} placeholder="https://" dir="ltr" value={l.url} className="text-start max-sm:order-3 max-sm:col-span-2" onChange={(e) => form.set('links', v.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} aria-invalid={!!form.errors[`links.${i}.url`]} />
              <Button variant="ghost" size="icon" aria-label={t('profile.removeLink')} onClick={() => form.set('links', v.links.filter((_, j) => j !== i))}><Trash2 /></Button>
              {form.errors[`links.${i}.label`] || form.errors[`links.${i}.url`] ? (
                <p className="col-span-full t-caption text-danger" role="alert">{err(form.errors[`links.${i}.label`] ?? form.errors[`links.${i}.url`])}</p>
              ) : null}
            </div>
          ))}
          <div>
            <Button size="sm" variant="outline" disabled={v.links.length >= 5} onClick={() => form.set('links', [...v.links, { label: '', url: '' }])} data-testid="add-link"><Plus />{t('profile.addLink')}</Button>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard>
        <SettingRow label={t('profile.public')} description={t('profile.publicHint')} htmlFor="pf-public">
          <Switch id="pf-public" checked={v.publicProfile} onCheckedChange={(c) => form.set('publicProfile', c)} data-testid="profile-public" />
        </SettingRow>
      </SettingsCard>

      <MyReviewCard />

      <SaveBar dirty={form.dirty} saving={update.isPending} onSave={onSave} onDiscard={form.reset} />
      {guard}
    </div>
  );
}
