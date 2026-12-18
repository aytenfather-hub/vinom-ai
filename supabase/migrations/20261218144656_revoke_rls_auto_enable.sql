-- public.rls_auto_enable() is created by Supabase (not by our migrations): a SECURITY DEFINER
-- event-trigger function behind the `ensure_rls` event trigger, which turns RLS on for every new
-- table in public. By default PUBLIC, anon and authenticated may EXECUTE it, so the advisor flags it
-- as reachable through /rest/v1/rpc. Event triggers fire without an EXECUTE check, so revoking it
-- keeps RLS auto-enable working (verified on vinom-staging before applying) while removing it from
-- the public API. Guarded so it also runs where the function does not exist (local test cluster).
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
