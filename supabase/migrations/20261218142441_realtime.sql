-- =====================================================================================
-- VINOM AI — 0004 Realtime: the studio listens to its own generations and notifications.
-- Realtime (postgres_changes) applies the same RLS policies, so each user only receives own rows.
-- =====================================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.generations, public.notifications;
  end if;
end $$;
