-- =====================================================================================
-- VINOM AI — 0006 policy hardening (from the Supabase security + performance advisors).
--   * is_admin() / project_role() move to a `private` schema: policies still use them, but they
--     are no longer callable through the public REST API (/rest/v1/rpc/...).
--   * Every policy is recreated with (select auth.uid()) / (select private.is_admin()) so Postgres
--     evaluates them once per query instead of once per row.
--   * Admin "for all" policies are split per action, so reads never evaluate two policies.
--   * Indexes for every foreign key (fast joins and fast account deletion).
-- Same access rules as before — re-verified by supabase/tests/rls.test.sql.
-- =====================================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
alter function public.is_admin() set schema private;
alter function public.project_role(uuid) set schema private;

-- drop every policy on our public tables, then recreate them below
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ------------------------------------------------------------------ profiles / plans / billing
create policy profiles_read on public.profiles for select
  using (is_public or user_id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_update_own on public.profiles for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy plans_read on public.plans for select using (true);
create policy subs_read_own on public.subscriptions for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy wallets_read_own on public.wallets for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy holds_read_own on public.credit_holds for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy ledger_read_own on public.credit_ledger for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy invoices_read_own on public.invoices for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy referrals_read_own on public.referrals for select using (referrer_id = (select auth.uid()) or (select private.is_admin()));

-- ------------------------------------------------------------------ catalog: public read, admin write
create policy providers_admin_read on public.providers for select using ((select private.is_admin()));
create policy providers_admin_insert on public.providers for insert with check ((select private.is_admin()));
create policy providers_admin_update on public.providers for update using ((select private.is_admin())) with check ((select private.is_admin()));
create policy providers_admin_delete on public.providers for delete using ((select private.is_admin()));

create policy models_read on public.models for select using (true);
create policy models_admin_insert on public.models for insert with check ((select private.is_admin()));
create policy models_admin_update on public.models for update using ((select private.is_admin())) with check ((select private.is_admin()));
create policy models_admin_delete on public.models for delete using ((select private.is_admin()));

create policy pricing_read on public.pricing_rules for select using (true);
create policy pricing_admin_insert on public.pricing_rules for insert with check ((select private.is_admin()));
create policy pricing_admin_update on public.pricing_rules for update using ((select private.is_admin())) with check ((select private.is_admin()));
create policy pricing_admin_delete on public.pricing_rules for delete using ((select private.is_admin()));

create policy preset_cat_read on public.preset_categories for select using (true);
create policy preset_cat_admin_insert on public.preset_categories for insert with check ((select private.is_admin()));
create policy preset_cat_admin_update on public.preset_categories for update using ((select private.is_admin())) with check ((select private.is_admin()));
create policy preset_cat_admin_delete on public.preset_categories for delete using ((select private.is_admin()));

create policy presets_read on public.presets for select using (enabled or (select private.is_admin()));
create policy presets_admin_insert on public.presets for insert with check ((select private.is_admin()));
create policy presets_admin_update on public.presets for update using ((select private.is_admin())) with check ((select private.is_admin()));
create policy presets_admin_delete on public.presets for delete using ((select private.is_admin()));

create policy flags_read on public.feature_flags for select using (true);
create policy flags_admin_insert on public.feature_flags for insert with check ((select private.is_admin()));
create policy flags_admin_update on public.feature_flags for update using ((select private.is_admin())) with check ((select private.is_admin()));
create policy flags_admin_delete on public.feature_flags for delete using ((select private.is_admin()));

create policy coupons_read on public.coupons for select using ((active and show_banner) or (select private.is_admin()));
create policy coupons_admin_insert on public.coupons for insert with check ((select private.is_admin()));
create policy coupons_admin_update on public.coupons for update using ((select private.is_admin())) with check ((select private.is_admin()));
create policy coupons_admin_delete on public.coupons for delete using ((select private.is_admin()));

create policy banned_words_admin on public.banned_words for all
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ------------------------------------------------------------------ projects + sharing
create policy projects_read on public.projects for select
  using (private.project_role(id) is not null or (select private.is_admin()));
create policy projects_insert on public.projects for insert with check (user_id = (select auth.uid()));
create policy projects_update on public.projects for update
  using (private.project_role(id) in ('owner', 'edit')) with check (private.project_role(id) in ('owner', 'edit'));
create policy projects_delete on public.projects for delete using (user_id = (select auth.uid()));

create policy members_read on public.project_members for select
  using (private.project_role(project_id) is not null or user_id = (select auth.uid()));
create policy members_owner_insert on public.project_members for insert with check (private.project_role(project_id) = 'owner');
create policy members_owner_update on public.project_members for update
  using (private.project_role(project_id) = 'owner') with check (private.project_role(project_id) = 'owner');
create policy members_owner_delete on public.project_members for delete using (private.project_role(project_id) = 'owner');

-- ------------------------------------------------------------------ generations / library
create policy gens_read on public.generations for select
  using (user_id = (select auth.uid()) or (published and deleted_at is null) or (select private.is_admin())
         or (project_id is not null and private.project_role(project_id) is not null));
create policy gens_update_own on public.generations for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy folders_own on public.folders for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy assets_read on public.assets for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy assets_update_own on public.assets for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy assets_delete_own on public.assets for delete using (user_id = (select auth.uid()));

create policy characters_read on public.characters for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy characters_update_own on public.characters for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy characters_delete_own on public.characters for delete using (user_id = (select auth.uid()));
create policy character_images_read on public.character_images for select using (user_id = (select auth.uid()));
create policy character_images_delete on public.character_images for delete using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------ community
create policy likes_read on public.likes for select using (true);
create policy likes_own on public.likes for insert with check (user_id = (select auth.uid())
  and exists (select 1 from public.generations g where g.id = generation_id and g.published and g.deleted_at is null));
create policy likes_delete_own on public.likes for delete using (user_id = (select auth.uid()));

create policy follows_read on public.follows for select using (true);
create policy follows_own on public.follows for insert with check (follower_id = (select auth.uid()));
create policy follows_delete_own on public.follows for delete using (follower_id = (select auth.uid()));

create policy comments_read on public.comments for select
  using (not hidden or user_id = (select auth.uid()) or (select private.is_admin()));
create policy comments_insert on public.comments for insert with check (user_id = (select auth.uid())
  and exists (select 1 from public.generations g where g.id = generation_id and g.published and g.deleted_at is null));
create policy comments_delete on public.comments for delete using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy reports_insert on public.reports for insert
  with check (reporter_id = (select auth.uid()) and status = 'open' and resolved_by is null);
create policy reports_read on public.reports for select using (reporter_id = (select auth.uid()) or (select private.is_admin()));
create policy reports_admin on public.reports for update using ((select private.is_admin())) with check ((select private.is_admin()));

-- ------------------------------------------------------------------ notifications / keys / support
create policy notifications_read_own on public.notifications for select using (user_id = (select auth.uid()));
create policy notifications_mark_own on public.notifications for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete using (user_id = (select auth.uid()));

create policy api_keys_read_own on public.api_keys for select using (user_id = (select auth.uid()));
create policy api_keys_revoke_own on public.api_keys for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy tickets_read_own on public.support_tickets for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy tickets_admin on public.support_tickets for update using ((select private.is_admin())) with check ((select private.is_admin()));

-- ------------------------------------------------------------------ admin-only reads (writes: service role)
create policy audit_admin_read on public.admin_audit_log for select using ((select private.is_admin()));
create policy app_settings_admin_read on public.app_settings for select using ((select private.is_admin()));
create policy admin_alerts_read on public.admin_alerts for select using ((select private.is_admin()));
create policy spend_daily_admin_read on public.spend_daily for select using ((select private.is_admin()));
create policy ai_usage_admin_read on public.ai_usage for select using ((select private.is_admin()));
create policy webhook_events_admin_read on public.webhook_events for select using ((select private.is_admin()));
-- rate_limits: RLS on, no policy on purpose (service role only)

-- ------------------------------------------------------------------ foreign-key indexes
create index if not exists admin_alerts_resolved_by_idx on public.admin_alerts (resolved_by);
create index if not exists admin_audit_log_actor_idx on public.admin_audit_log (actor_id);
create index if not exists api_keys_user_idx on public.api_keys (user_id);
create index if not exists app_settings_updated_by_idx on public.app_settings (updated_by);
create index if not exists assets_folder_idx on public.assets (folder_id);
create index if not exists assets_generation_idx on public.assets (generation_id);
create index if not exists character_images_character_idx on public.character_images (character_id);
create index if not exists character_images_user_idx on public.character_images (user_id);
create index if not exists characters_generation_idx on public.characters (generation_id);
create index if not exists comments_user_idx on public.comments (user_id);
create index if not exists credit_holds_user_idx on public.credit_holds (user_id);
create index if not exists credit_ledger_actor_idx on public.credit_ledger (actor_id);
create index if not exists folders_parent_idx on public.folders (parent_id);
create index if not exists folders_user_idx on public.folders (user_id);
create index if not exists generations_model_idx on public.generations (model_slug);
create index if not exists generations_project_idx on public.generations (project_id);
create index if not exists models_provider_idx on public.models (provider_id);
create index if not exists presets_category_idx on public.presets (category_id);
create index if not exists pricing_rules_model_idx on public.pricing_rules (model_slug);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
create index if not exists reports_generation_idx on public.reports (generation_id);
create index if not exists reports_reporter_idx on public.reports (reporter_id);
create index if not exists reports_resolved_by_idx on public.reports (resolved_by);
create index if not exists reports_target_user_idx on public.reports (target_user_id);
create index if not exists subscriptions_plan_idx on public.subscriptions (plan_id);
create index if not exists support_tickets_assignee_idx on public.support_tickets (assignee_id);
create index if not exists support_tickets_user_idx on public.support_tickets (user_id);
