'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { plans } from '@/config/plans';
import { useAdmin, type AdminUserRow, type Paged } from '@/lib/api/admin';
import { l10n } from '@/lib/utils';
import { DataTable, ErrorState, FilterSelect, PageHeader, Pagination, SearchInput, StatusBadge, Toolbar, When, type Column } from './kit';

export function PlanName({ id }: { id: string }) {
  const locale = useLocale();
  const p = plans.find((x) => x.id === id);
  return <>{p ? l10n(p.name, locale) : id}</>;
}

export function UserCell({ name, sub, seed }: { name: string; sub?: string; seed: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar seed={seed} name={name} size={30} />
      <span className="min-w-0">
        <span className="block truncate t-label text-text">{name}</span>
        {sub ? <span className="block truncate t-caption text-text-muted" dir="ltr">{sub}</span> : null}
      </span>
    </span>
  );
}

export function UsersPage() {
  const t = useTranslations('admin.users');
  const tc = useTranslations('admin.common');
  const router = useRouter();
  const [q, setQ] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [plan, setPlan] = React.useState('');
  const [page, setPage] = React.useState(1);
  React.useEffect(() => setPage(1), [q, status, plan]);
  const query = useAdmin<Paged<AdminUserRow>>('users', { q, status, plan, page, pageSize: 15 });
  const locale = useLocale();

  const cols: Column<AdminUserRow>[] = [
    { key: 'user', header: t('col.user'), cell: (u) => <UserCell name={u.displayName} sub={u.email} seed={u.avatarSeed} /> },
    { key: 'plan', header: t('col.plan'), cell: (u) => <span className="inline-flex items-center gap-1.5"><PlanName id={u.planId} />{u.role === 'admin' ? <StatusBadge status="admin" /> : null}</span> },
    { key: 'balance', header: t('col.balance'), cell: (u) => <Credits value={u.balance} className="t-credits" /> },
    { key: 'status', header: t('col.status'), cell: (u) => <StatusBadge status={u.status} /> },
    { key: 'joined', header: t('col.joined'), cell: (u) => <When iso={u.createdAt} /> },
    { key: 'seen', header: t('col.lastSeen'), cell: (u) => <When iso={u.lastSeenAt} relative /> },
  ];

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t('search')} testId="admin-users-search" />
        <FilterSelect label={t('col.status')} value={status} onChange={setStatus} options={(['active', 'suspended', 'banned'] as const).map((s) => ({ value: s, label: tc(`statusShort.${s}`) }))} />
        <FilterSelect label={t('col.plan')} value={plan} onChange={setPlan} options={plans.map((p) => ({ value: p.id, label: l10n(p.name, locale) }))} />
        {query.data ? <Badge variant="outline" className="ms-auto">{tc('total', { count: query.data.total })}</Badge> : null}
      </Toolbar>
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <>
          <DataTable testId="admin-users-table" columns={cols} rows={query.data?.items} rowKey={(u) => u.id} loading={query.isLoading} onRowClick={(u) => router.push(`/admin/users/${u.id}`)} empty={t('empty')} />
          {query.data ? <Pagination page={query.data.page} pageSize={query.data.pageSize} total={query.data.total} onPage={setPage} /> : null}
        </>
      )}
    </div>
  );
}
