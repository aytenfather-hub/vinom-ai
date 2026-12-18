-- rate_limits is touched only by public.rate_limit_hit() (SECURITY DEFINER, service_role only).
-- It already had RLS on, no policy and no client grants, which the advisor reports as
-- "RLS enabled, no policy". An explicit deny-all policy for client roles states that intent in the
-- schema and keeps the advisor clean. The service role bypasses RLS and is unaffected.
create policy rate_limits_no_client_access on public.rate_limits
  as restrictive for all to anon, authenticated
  using (false) with check (false);
