'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, Send, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge, DemoTag } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Field, Input } from '@/components/ui/input';
import { Progress, Select } from '@/components/ui/controls';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Credits } from '@/components/ui/spark';
import { useMe } from '@/lib/api/hooks';
import { useTeam, useTeamActions } from '@/lib/api/settings';
import { useUi } from '@/lib/stores/ui';
import { TEAM_ROLES, teamInviteSchema } from './schemas';
import type { TeamMember } from './types';
import { SectionHeader, SectionSkeleton, SettingsCard, apiErrorKey, useErrorText, useToastError } from './kit';
import { fmtNumber, fmtRelative } from '@/lib/utils';

type Role = TeamMember['role'];

export function TeamSection() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const err = useErrorText();
  const toastError = useToastError();
  const openModal = useUi((s) => s.openModal);
  const { data: me } = useMe();
  const team = useTeam();
  const a = useTeamActions();
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState<Role>('member');
  const [emailErr, setEmailErr] = React.useState<string>();
  const [toRemove, setToRemove] = React.useState<TeamMember | null>(null);
  // Plan changes (billing) must refresh the gate.
  const planId = me?.plan.id;
  const { refetch } = team;
  React.useEffect(() => { if (planId) refetch(); }, [planId, refetch]);

  if (!me || !team.data) return <><SectionHeader title={t('nav.team')} description={t('team.subtitle')} /><SectionSkeleton /></>;
  const d = team.data;
  const roleOptions = TEAM_ROLES.map((r) => ({ value: r, label: t(`team.roles.${r}`) }));

  if (!d.allowed) {
    return (
      <div className="flex flex-col gap-4">
        <SectionHeader title={t('nav.team')} description={t('team.subtitle')} />
        <SettingsCard testId="team-upgrade">
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-ultra-soft text-ultra"><Users className="size-6" /></span>
            <h2 className="text-[18px] font-semibold text-text">{t('team.lockedTitle')}</h2>
            <p className="max-w-md t-body text-text-muted">{t('team.lockedBody')}</p>
            <ul className="flex flex-wrap justify-center gap-2 t-caption text-text-muted">
              {(['seats', 'pool', 'roles', 'invoices'] as const).map((k) => <li key={k} className="rounded-full border border-line px-2.5 py-1">{t(`team.perks.${k}`)}</li>)}
            </ul>
            <Button variant="primary" className="mt-2" onClick={() => openModal('upgrade', { reason: 'feature_locked', plan: 'business' })} data-testid="team-upgrade-cta">{t('team.upgrade')}</Button>
          </div>
        </SettingsCard>
      </div>
    );
  }

  const used = d.members.length + 1;
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = teamInviteSchema.safeParse({ email, role });
    if (!r.success) { setEmailErr(r.error.issues[0]?.message); return; }
    try { await a.invite.mutateAsync(r.data); toast.success(t('team.invited', { email: r.data.email })); setEmail(''); setEmailErr(undefined); }
    catch (x) { setEmailErr(apiErrorKey(x)); }
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.team')} description={t('team.subtitle')} />

      <div className="grid gap-3 sm:grid-cols-2" data-testid="team-stats">
        <div className="rounded-lg border border-line bg-surface-1 p-4">
          <p className="t-caption text-text-muted">{t('team.seats')}</p>
          <p className="mt-1 font-mono text-[24px] font-semibold text-text" dir="ltr" data-testid="team-seats">{used}/{d.seats}</p>
          <Progress value={(used / d.seats) * 100} tone="text" className="mt-2" />
        </div>
        <div className="rounded-lg border border-line bg-surface-1 p-4">
          <p className="t-caption text-text-muted">{t('team.pool')}</p>
          <p className="mt-1"><Credits value={fmtNumber(d.pool?.balance ?? 0, locale)} className="text-[24px] text-text" sparkClassName="text-ember-ink" /></p>
          <p className="mt-1 t-caption text-text-muted">{t('team.poolUsed', { n: fmtNumber(d.pool?.usedThisMonth ?? 0, locale) })}</p>
        </div>
      </div>

      <SettingsCard title={t('team.invite')} description={t('team.inviteHint')}>
        <form onSubmit={invite} className="grid gap-2 sm:grid-cols-[1fr_160px_auto] sm:items-start" noValidate>
          <Field htmlFor="team-email" error={err(emailErr)}>
            <Input id="team-email" type="email" dir="ltr" className="text-start" placeholder="teammate@company.com" value={email} onChange={(e) => { setEmail(e.target.value); setEmailErr(undefined); }} aria-label={t('team.email')} aria-invalid={!!emailErr} data-testid="team-email" />
          </Field>
          <Select ariaLabel={t('team.role')} value={role} onValueChange={(v) => setRole(v as Role)} options={roleOptions} className="h-11" />
          <Button type="submit" className="h-11" disabled={!email || a.invite.isPending || used >= d.seats} data-testid="team-invite">{a.invite.isPending ? <Loader2 className="animate-spin" /> : <Send className="rtl:-scale-x-100" />}{t('team.sendInvite')}</Button>
        </form>
      </SettingsCard>

      <SettingsCard title={t('team.members')} actions={<DemoTag label={t('demo')} />} bodyClassName="px-0 md:px-0 pb-2 md:pb-2" testId="team-members">
        <ul className="flex flex-col">
          <li className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-6">
            <Avatar seed={me.profile.avatarSeed} name={me.profile.displayName} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate t-label text-text">{d.owner?.name} <span className="t-caption text-text-muted">({t('team.you')})</span></p>
              <p className="truncate t-caption text-text-muted" dir="ltr">{d.owner?.email}</p>
            </div>
            <Badge variant="pro">{t('team.roles.owner')}</Badge>
          </li>
          {d.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 md:px-6" data-testid="team-member">
              <Avatar seed={m.email} name={m.name ?? m.email} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 t-label text-text">
                  <span className="truncate">{m.name ?? m.email.split('@')[0]}</span>
                  {m.status === 'invited' ? <Badge variant="warning">{t('team.pending')}</Badge> : null}
                </p>
                <p className="truncate t-caption text-text-muted"><span dir="ltr">{m.email}</span> · {m.status === 'invited' ? t('team.invitedAgo', { when: fmtRelative(m.addedAt, locale) }) : t('team.used', { n: fmtNumber(m.creditsUsed, locale) })}</p>
              </div>
              <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-end">
                <Select ariaLabel={`${t('team.role')} — ${m.email}`} value={m.role} onValueChange={async (v) => { try { await a.setRole.mutateAsync({ id: m.id, role: v as Role }); toast.success(t('team.roleChanged')); } catch (e) { toastError(e); } }} options={roleOptions} className="h-9 w-32" />
                <Button size="icon" variant="ghost" aria-label={t('team.remove', { email: m.email })} onClick={() => setToRemove(m)} data-testid={`team-remove-${m.email}`}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      </SettingsCard>

      <ConfirmDialog
        open={!!toRemove}
        onOpenChange={(v) => { if (!v) setToRemove(null); }}
        title={toRemove?.status === 'invited' ? t('team.revokeTitle') : t('team.removeTitle')}
        description={toRemove ? t('team.removeBody', { email: toRemove.email }) : ''}
        confirmLabel={t('team.removeConfirm')}
        cancelLabel={t('cancel')}
        danger
        pending={a.remove.isPending}
        onConfirm={async () => { if (!toRemove) return; try { await a.remove.mutateAsync(toRemove.id); toast.success(t('team.removed')); setToRemove(null); } catch (e) { toastError(e); } }}
      />
    </div>
  );
}
