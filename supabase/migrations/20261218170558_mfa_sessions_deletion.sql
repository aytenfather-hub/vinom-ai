-- =====================================================================================
-- VINOM AI — two-factor sign-in, device sessions and account deletion (step 2.2).
--   * private.mfa_ok(): true when the request's token is aal2, or the user has no verified 2FA
--     factor. A RESTRICTIVE policy on every public table (and on storage.objects) requires it for
--     signed-in clients, so a password alone (aal1 token) cannot read or write a 2FA account's data,
--     even by calling the REST API directly.
--   * mfa_recovery_codes: one-time backup codes, stored as salted scrypt hashes, server only.
--   * auth_sessions_for() / auth_revoke_session(): the server lists and signs out a user's devices.
--     Service role only; every call is scoped to the user id the server validated.
--   * profiles.deletion_requested_at: account deletion with a 30-day grace period.
-- =====================================================================================

create or replace function private.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function private.mfa_ok() from public, anon;
grant execute on function private.mfa_ok() to authenticated, service_role;

-- ------------------------------------------------------------------ recovery codes
create table public.mfa_recovery_codes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index mfa_recovery_codes_user_idx on public.mfa_recovery_codes (user_id);
alter table public.mfa_recovery_codes enable row level security;
revoke all on public.mfa_recovery_codes from anon, authenticated;
create policy mfa_recovery_codes_no_client_access on public.mfa_recovery_codes
  as restrictive for all to anon, authenticated
  using (false) with check (false);

-- ------------------------------------------------------------------ account deletion
alter table public.profiles add column deletion_requested_at timestamptz;
create index profiles_deletion_due_idx on public.profiles (deletion_requested_at) where deletion_requested_at is not null;

-- ------------------------------------------------------------------ device sessions
create or replace function public.auth_sessions_for(p_user uuid)
returns table (id uuid, created_at timestamptz, last_active_at timestamptz, user_agent text, ip text, aal text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at,
         greatest(s.created_at, s.updated_at, (s.refreshed_at at time zone 'UTC')),
         s.user_agent, host(s.ip), s.aal::text
  from auth.sessions s
  where s.user_id = p_user and (s.not_after is null or s.not_after > now())
  order by 3 desc
  limit 50;
$$;

create or replace function public.auth_revoke_session(p_user uuid, p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions where id = p_session and user_id = p_user;
  return found;
end $$;

revoke all on function public.auth_sessions_for(uuid) from public, anon, authenticated;
revoke all on function public.auth_revoke_session(uuid, uuid) from public, anon, authenticated;
grant execute on function public.auth_sessions_for(uuid) to service_role;
grant execute on function public.auth_revoke_session(uuid, uuid) to service_role;

-- ------------------------------------------------------------------ 2FA gate on every table
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' loop
    execute format(
      'create policy mfa_required on public.%I as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
  end loop;
end $$;

create policy "mfa required" on storage.objects as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));
