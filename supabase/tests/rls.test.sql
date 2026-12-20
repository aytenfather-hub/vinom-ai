-- =====================================================================================
-- VINOM AI — RLS + credits tests, run as the REAL roles (anon / authenticated / service_role),
-- never as a superuser. Any failed assertion aborts the run (psql -v ON_ERROR_STOP=1).
-- Users: alice (free), bob (pro), carol (admin).
-- =====================================================================================
\pset tuples_only on
\pset format unaligned
\set alice '\'00000000-0000-4000-8000-00000000000a\''
\set bob   '\'00000000-0000-4000-8000-00000000000b\''
\set carol '\'00000000-0000-4000-8000-00000000000c\''
\set gA    '\'10000000-0000-4000-8000-0000000000a1\''
\set gB    '\'10000000-0000-4000-8000-0000000000b1\''
\set gB2   '\'10000000-0000-4000-8000-0000000000b2\''
\set pA    '\'20000000-0000-4000-8000-0000000000a1\''

-- ------------------------------------------------------------------ helpers (invoker rights)
create schema tests;
create table tests.passed (n serial, label text);
grant usage on schema tests to anon, authenticated, service_role;
grant insert on tests.passed to anon, authenticated, service_role;
grant usage on sequence tests.passed_n_seq to anon, authenticated, service_role;

create function tests.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  insert into tests.passed (label) values (label);
end $$;

create function tests.throws(stmt text, pattern text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm ilike '%' || pattern || '%' then
      insert into tests.passed (label) values (label);
      return;
    end if;
    raise exception 'FAIL: % (wrong error: %)', label, sqlerrm;
  end;
  raise exception 'FAIL: % (no error raised)', label;
end $$;

-- rows affected by a DML statement (0 = blocked by RLS)
create function tests.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt; get diagnostics n = row_count; return n;
end $$;
-- passes when the statement changes nothing: 0 rows, or refused outright (e.g. Storage blocks direct deletes)
create function tests.no_effect(stmt text, label text) returns void language plpgsql as $$
declare n int;
begin
  begin
    execute stmt; get diagnostics n = row_count;
  exception when others then
    n := 0;
  end;
  perform tests.ok(n = 0, label);
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ------------------------------------------------------------------ fixtures (Supabase Auth + server)
insert into auth.users (id, email, raw_user_meta_data) values
  (:alice, 'alice@test.local', '{"name":"Alice","locale":"ar"}'),
  (:bob,   'bob@test.local',   '{"full_name":"Bob"}'),
  (:carol, 'carol@test.local', '{}');
-- the exact promotion command the owner runs once for their own account:
update public.profiles set role = 'admin' where user_id = (select id from auth.users where email = 'carol@test.local');

set role service_role;
select tests.ok((select count(*) from public.profiles where user_id in (:alice, :bob, :carol)) = 3, 'signup trigger creates profiles');
select tests.ok((select count(*) from public.wallets where balance = 0 and user_id in (:alice, :bob, :carol)) = 3, 'signup trigger creates empty wallets');
select tests.ok((select locale from public.profiles where user_id = :alice) = 'ar', 'signup keeps the chosen locale');
update public.subscriptions set plan_id = 'pro' where user_id = :bob;
select public.grant_credits(:alice, 50, 'purchase', 'Top-up · 50 credits', 'pi_test_1');
select public.grant_credits(:bob, 100, 'subscription', 'Pro plan — monthly credits', 'in_test_1');
insert into public.generations (id, user_id, tool, cost, status, published) values
  (:gA, :alice, 'image.create', 4, 'succeeded', false),
  (:gB, :bob, 'image.create', 4, 'succeeded', true),
  (:gB2, :bob, 'video.create', 30, 'succeeded', false);
insert into storage.objects (bucket_id, name, owner) values
  ('generations', :alice || '/gA.png', :alice),
  ('generations', :bob || '/gB.png', :bob),
  ('uploads', :bob || '/ref.png', :bob);
insert into public.notifications (user_id, kind, title) values (:alice, 'welcome', 'welcome');
insert into public.api_keys (user_id, name, prefix, secret_hash) values (:alice, 'ci', 'vn_test_ab12', 'sha256-secret');
reset role;

-- =====================================================================================
-- A. anonymous visitor
-- =====================================================================================
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select tests.ok((select count(*) from public.plans) = 5, 'anon: reads plans');
select tests.ok((select count(*) from public.presets) > 300, 'anon: reads presets');
select tests.throws('select hidden_prompt from public.presets limit 1', 'permission denied', 'anon: preset hidden prompts are server-only');
select tests.ok((select count(*) from public.wallets) = 0, 'anon: sees no wallets');
select tests.ok((select count(*) from public.credit_ledger) = 0, 'anon: sees no ledger');
select tests.ok((select count(*) from public.generations) = 1, 'anon: sees only published generations');
select tests.throws($$insert into public.generations (user_id, tool, cost) values ('00000000-0000-4000-8000-00000000000a', 'x', 0)$$, 'permission denied', 'anon: cannot insert generations');
select tests.throws($$select public.reserve_credits('00000000-0000-4000-8000-00000000000a', gen_random_uuid(), 1, 'x')$$, 'permission denied', 'anon: cannot call reserve_credits');
select tests.throws('select * from public.app_settings', 'permission denied', 'anon: no settings');
select tests.ok((select count(*) from storage.objects) = 0, 'anon: no storage objects');
select tests.throws('select public.is_admin()', 'does not exist', 'anon: role helpers are not in the public API');
select tests.ok((select count(*) from pg_policies where schemaname = 'public' and qual ~ 'auth\.uid\(\)' and qual !~ 'SELECT auth\.uid\(\)') = 0, 'policies evaluate auth.uid() once per query');
select tests.ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.prosecdef
                    and p.proname <> 'verify_billing_document' -- public on purpose: /verify/<token> (returns no personal data)
                    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) = 0,
                'no SECURITY DEFINER function in public is callable by clients');
select tests.ok((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relkind = 'r'
                    and not exists (select 1 from pg_policies pp where pp.schemaname = 'public' and pp.tablename = c.relname)) = 0,
                'every public table has an explicit policy');
select tests.throws('select * from public.rate_limits', 'permission denied', 'anon: rate limits are server-only');
reset role;

-- =====================================================================================
-- B. alice (free user)
-- =====================================================================================
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', false);
select tests.ok((select count(*) from public.wallets) = 1 and (select balance from public.wallets) = 50, 'alice: sees only her wallet');
select tests.ok(tests.affected('update public.wallets set balance = 999') = 0, 'alice: cannot change her balance');
select tests.throws($$select public.reserve_credits('00000000-0000-4000-8000-00000000000a', gen_random_uuid(), 1, 'x')$$, 'permission denied', 'alice: cannot call reserve_credits');
select tests.throws($$select public.grant_credits('00000000-0000-4000-8000-00000000000a', 1000, 'bonus', 'free money')$$, 'permission denied', 'alice: cannot call grant_credits');
select tests.throws($$select public.release_credits('10000000-0000-4000-8000-0000000000a1', 'x')$$, 'permission denied', 'alice: cannot call release_credits');
select tests.throws($$insert into public.credit_ledger (user_id, kind, amount, balance_after, description) values ('00000000-0000-4000-8000-00000000000a', 'bonus', 1000, 1000, 'x')$$, 'row-level security', 'alice: cannot write the ledger');
select tests.throws($$insert into public.generations (user_id, tool, cost) values ('00000000-0000-4000-8000-00000000000a', 'image.create', 0)$$, 'permission denied', 'alice: cannot insert a generation (client cost)');
select tests.throws($$update public.generations set cost = 0 where id = '10000000-0000-4000-8000-0000000000a1'$$, 'permission denied', 'alice: cannot change generation cost');
select tests.throws($$update public.generations set status = 'failed' where id = '10000000-0000-4000-8000-0000000000a1'$$, 'permission denied', 'alice: cannot change generation status');
select tests.ok(tests.affected($$update public.generations set favorite = true, published = true where id = '10000000-0000-4000-8000-0000000000a1'$$) = 1, 'alice: can favorite/publish her generation');
select tests.ok(tests.affected($$update public.generations set favorite = true where id = '10000000-0000-4000-8000-0000000000b1'$$) = 0, 'alice: cannot touch bob''s generation');
select tests.ok((select count(*) from public.generations where id = '10000000-0000-4000-8000-0000000000b2') = 0, 'alice: cannot see bob''s private generation');
select tests.throws($$update public.profiles set role = 'admin' where user_id = '00000000-0000-4000-8000-00000000000a'$$, 'permission denied', 'alice: cannot promote herself');
select tests.throws($$update public.profiles set status = 'active' where user_id = '00000000-0000-4000-8000-00000000000a'$$, 'permission denied', 'alice: cannot unban herself');
select tests.ok(tests.affected($$update public.profiles set display_name = 'Alice A' where user_id = '00000000-0000-4000-8000-00000000000a'$$) = 1, 'alice: edits her profile');
select tests.ok(tests.affected($$update public.profiles set display_name = 'hacked' where user_id = '00000000-0000-4000-8000-00000000000b'$$) = 0, 'alice: cannot edit bob''s profile');
select tests.ok((select count(*) from public.subscriptions) = 1, 'alice: sees only her subscription');
select tests.ok(tests.affected($$update public.subscriptions set plan_id = 'business'$$) = 0, 'alice: cannot upgrade herself');
-- projects + sharing
insert into public.projects (id, user_id, name) values ('20000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 'Launch');
select tests.throws($$insert into public.projects (user_id, name) values ('00000000-0000-4000-8000-00000000000b', 'spoof')$$, 'row-level security', 'alice: cannot create a project as bob');
insert into public.project_members (project_id, user_id, email, role, accepted) values ('20000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000b', 'bob@test.local', 'edit', true);
-- notifications / api keys
select tests.ok(tests.affected('update public.notifications set read = true') = 1, 'alice: marks notifications read');
select tests.throws($$update public.notifications set title = 'x'$$, 'permission denied', 'alice: cannot rewrite notifications');
select tests.throws('select secret_hash from public.api_keys', 'permission denied', 'alice: api key hashes are never readable');
select tests.ok((select count(*) from public.api_keys) = 1, 'alice: lists her api keys');
-- community
insert into public.likes (user_id, generation_id) values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000b1');
select tests.ok((select likes_count from public.generations where id = '10000000-0000-4000-8000-0000000000b1') = 1, 'likes_count follows likes');
select tests.throws($$insert into public.likes (user_id, generation_id) values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000b2')$$, 'row-level security', 'alice: cannot like a private generation');
select tests.throws($$insert into public.likes (user_id, generation_id) values ('00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-0000000000b1')$$, 'row-level security', 'alice: cannot like as bob');
select tests.throws($$insert into public.comments (user_id, generation_id, body) values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000b2', 'hi')$$, 'row-level security', 'alice: cannot comment on a private generation');
insert into public.follows (follower_id, followee_id) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b');
insert into public.reports (reporter_id, generation_id, reason) values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000b1', 'spam');
select tests.throws($$insert into public.reports (reporter_id, generation_id, reason, status) values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000b1', 'spam', 'removed')$$, 'row-level security', 'alice: cannot file a pre-resolved report');
select tests.throws($$insert into public.assets (user_id, kind, source, name, storage_path) values ('00000000-0000-4000-8000-00000000000a', 'image', 'upload', 'x', 'x')$$, 'permission denied', 'alice: assets are registered by the server only');
select tests.throws($$insert into public.support_tickets (user_id, email, category, subject, body) values ('00000000-0000-4000-8000-00000000000a', 'a@b.c', 'x', 'x', 'x')$$, 'row-level security', 'alice: tickets go through the server');
select tests.ok((select count(*) from public.app_settings) = 0 and (select count(*) from public.spend_daily) = 0 and (select count(*) from public.admin_alerts) = 0, 'alice: no admin tables');
select tests.throws($$select public.rate_limit_hit('x', 1, 60)$$, 'permission denied', 'alice: cannot touch rate limits');
select tests.throws($$select public.reserve_spend('fal', 0)$$, 'permission denied', 'alice: cannot touch the spend cap');
-- storage
insert into storage.objects (bucket_id, name, owner) values ('uploads', '00000000-0000-4000-8000-00000000000a/ref.png', '00000000-0000-4000-8000-00000000000a');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('uploads', '00000000-0000-4000-8000-00000000000b/evil.png')$$, 'row-level security', 'alice: cannot upload into bob''s folder');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('uploads', 'evil.png')$$, 'row-level security', 'alice: cannot upload outside a user folder');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('generations', '00000000-0000-4000-8000-00000000000a/fake.png')$$, 'row-level security', 'alice: cannot write the generations bucket');
select tests.ok((select count(*) from storage.objects where bucket_id = 'generations') = 1, 'alice: reads only her generation files');
select tests.ok((select count(*) from storage.objects where bucket_id = 'uploads') = 1, 'alice: reads only her uploads');
select tests.no_effect($$delete from storage.objects where name like '00000000-0000-4000-8000-00000000000b/%'$$, 'alice: cannot delete bob''s files');
reset role;

-- =====================================================================================
-- C. bob (pro, invited as editor on alice's project)
-- =====================================================================================
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', false);
select tests.ok((select count(*) from public.wallets) = 1 and (select balance from public.wallets) = 100, 'bob: sees only his wallet');
select tests.ok((select count(*) from public.projects) = 1, 'bob: sees the shared project');
select tests.ok(tests.affected($$update public.projects set name = 'Launch v2'$$) = 1, 'bob: editor can rename');
select tests.throws($$update public.projects set user_id = '00000000-0000-4000-8000-00000000000b'$$, 'permission denied', 'bob: editor cannot take ownership');
select tests.ok(tests.affected('delete from public.projects') = 0, 'bob: editor cannot delete');
select tests.ok(tests.affected($$update public.project_members set role = 'edit', email = 'x@y.z'$$) = 0, 'bob: cannot change membership');
select tests.ok((select count(*) from storage.objects where name like '00000000-0000-4000-8000-00000000000a/%') = 0, 'bob: cannot see alice''s files');
select tests.ok((select count(*) from public.generations where id = '10000000-0000-4000-8000-0000000000a1') = 1, 'bob: sees alice''s generation once she published it');
reset role;

-- =====================================================================================
-- D. carol (admin)
-- =====================================================================================
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', false);
select tests.ok((select count(*) from public.wallets where user_id in (:alice, :bob, :carol)) = 3, 'admin: sees all wallets');
select tests.ok((select count(*) from public.app_settings) >= 4, 'admin: sees settings');
select tests.ok(tests.affected($$update public.presets set featured = true where slug = (select slug from public.presets order by sort limit 1)$$) = 1, 'admin: edits presets');
select tests.throws($$select public.grant_credits('00000000-0000-4000-8000-00000000000c', 1000, 'bonus', 'x')$$, 'permission denied', 'admin: credits only change through the audited server path');
select tests.throws($$update public.profiles set role = 'admin' where user_id = '00000000-0000-4000-8000-00000000000a'$$, 'permission denied', 'admin: role changes only through the server');
reset role;

-- =====================================================================================
-- E. server (service role): atomic credits, capture, automatic refund
-- =====================================================================================
set role service_role;
select tests.ok(public.reserve_credits(:alice, '30000000-0000-4000-8000-000000000001', 10, 'Generation · test') is not null, 'reserve ok');
select tests.ok((select balance = 40 and held = 10 from public.wallets where user_id = :alice), 'reserve moves credits to held');
select public.capture_credits('30000000-0000-4000-8000-000000000001');
select public.capture_credits('30000000-0000-4000-8000-000000000001');
select tests.ok((select balance = 40 and held = 0 and lifetime_spent = 10 from public.wallets where user_id = :alice), 'capture settles once');
insert into public.generations (id, user_id, tool, cost, status) values ('30000000-0000-4000-8000-000000000002', :alice, 'video.create', 5, 'running');
select public.reserve_credits(:alice, '30000000-0000-4000-8000-000000000002', 5, 'Generation · fail');
select public.release_credits('30000000-0000-4000-8000-000000000002', 'provider_error');
select public.release_credits('30000000-0000-4000-8000-000000000002', 'provider_error');
select tests.ok((select balance = 40 and held = 0 from public.wallets where user_id = :alice), 'failure refunds exactly once');
select tests.ok((select refunded from public.generations where id = '30000000-0000-4000-8000-000000000002'), 'failed generation is marked refunded');
select tests.ok((select count(*) from public.credit_ledger where kind = 'refund' and ref = '30000000-0000-4000-8000-000000000002') = 1, 'one refund ledger row');
select tests.throws($$select public.reserve_credits('00000000-0000-4000-8000-00000000000a', gen_random_uuid(), 1000, 'x')$$, 'insufficient_credits', 'cannot spend more than the balance');
select tests.throws($$select public.reserve_credits('00000000-0000-4000-8000-00000000000a', gen_random_uuid(), 0, 'x')$$, 'invalid_amount', 'zero cost rejected');
select tests.throws($$select public.grant_credits('00000000-0000-4000-8000-00000000000a', -5, 'bonus', 'x')$$, 'only admins can deduct', 'negative grant needs an admin actor');
select tests.throws($$select public.grant_credits('00000000-0000-4000-8000-00000000000a', 50, 'purchase', 'dup', 'pi_test_1')$$, 'duplicate key', 'a payment can credit only once');
select tests.ok(public.grant_daily_credits(:alice) = 10 and public.grant_daily_credits(:alice) = 0, 'daily credits once per day (free plan)');
select tests.ok(public.grant_credits(:bob, 50, 'bonus', 'Welcome gift', 'welcome:bob') = 150, 'welcome gift is granted');
select tests.throws($$select public.grant_credits('00000000-0000-4000-8000-00000000000b', 50, 'bonus', 'Welcome gift', 'welcome:bob')$$, 'duplicate key', 'welcome gift only once');
select tests.ok((select balance from public.wallets where user_id = :bob) = 150, 'a refused second gift leaves the balance alone');
select tests.ok(public.grant_daily_credits(:bob) = 0, 'no daily credits on paid plans');
select public.grant_credits(:alice, -3, 'admin_adjust', 'QA', null, :carol);
select tests.ok((select count(*) from public.admin_audit_log where action = 'credits.adjust') = 1, 'admin adjustments are audited');

-- F. provider spend cap
update public.app_settings set value = '1.00' where key = 'spend.daily_cap_usd';
select tests.ok(public.reserve_spend('fal', 0.40) and public.reserve_spend('anthropic', 0.40), 'spend under the cap passes');
select tests.ok((select count(*) from public.admin_alerts where kind = 'spend_cap_near') = 1, 'alert at 80% of the cap');
select tests.ok(not public.reserve_spend('fal', 0.40), 'spend over the cap is refused');
select tests.ok((select count(*) from public.admin_alerts where kind = 'spend_cap_reached') = 1, 'alert when the cap is reached');
select public.adjust_spend('fal', -0.40);
select tests.ok(public.reserve_spend('fal', 0.40), 'refunded spend frees the budget');

-- G. rate limit / H. webhooks
select tests.ok(public.rate_limit_hit('login:ip:test', 3, 60) and public.rate_limit_hit('login:ip:test', 3, 60) and public.rate_limit_hit('login:ip:test', 3, 60), 'rate limit allows up to the limit');
select tests.ok(not public.rate_limit_hit('login:ip:test', 3, 60), 'rate limit blocks after the limit');
select tests.ok(public.webhook_claim('stripe', 'evt_1', 'invoice.paid', '{}') = 'new', 'webhook: first delivery is handled');
select tests.ok(public.webhook_claim('stripe', 'evt_1', 'invoice.paid', '{}') = 'duplicate', 'webhook: duplicate delivery is skipped');
select public.webhook_finish('stripe', 'evt_1', 'failed', 'boom');
select tests.ok(public.webhook_claim('stripe', 'evt_1', 'invoice.paid', '{}') = 'retry', 'webhook: failed event can be retried');
select tests.ok((select count(*) from public.admin_alerts where kind = 'webhook_failed') = 1, 'webhook failure raises an alert');
reset role;

-- I. two-factor gate: with a verified factor, a password-only (aal1) token reaches nothing
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), :bob, 'rls test', 'totp', 'verified', now(), now());
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated","aal":"aal1"}', false);
select tests.ok((select count(*) from public.wallets) = 0 and (select count(*) from public.generations where user_id = :bob) = 0,
                '2FA user with a password-only token cannot read their data');
select tests.ok(tests.affected($$update public.profiles set bio = 'x' where user_id = '00000000-0000-4000-8000-00000000000b'$$) = 0,
                '2FA user with a password-only token cannot write');
select tests.ok((select count(*) from storage.objects) = 0, '2FA user with a password-only token cannot list files');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated","aal":"aal2"}', false);
select tests.ok((select count(*) from public.wallets where user_id = :bob) = 1, '2FA user who entered a code reads their data');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","aal":"aal1"}', false);
select tests.ok((select count(*) from public.wallets where user_id = :alice) = 1, 'users without 2FA are unaffected');
select tests.throws('select * from public.mfa_recovery_codes', 'permission denied', 'recovery codes are server-only');
select tests.throws($$select * from public.auth_sessions_for('00000000-0000-4000-8000-00000000000a')$$, 'permission denied', 'device list is server-only');
select tests.throws($$select public.auth_revoke_session('00000000-0000-4000-8000-00000000000a', gen_random_uuid())$$, 'permission denied', 'signing out devices is server-only');
select tests.throws($$update public.profiles set deletion_requested_at = now() where user_id = '00000000-0000-4000-8000-00000000000a'$$, 'permission denied', 'users cannot set the deletion date directly');
reset role;

-- J. device sessions (server, scoped to the validated user id)
insert into auth.sessions (id, user_id, user_agent, ip, created_at, updated_at) values
  ('30000000-0000-4000-8000-0000000000a1', :alice, 'Mozilla/5.0 (iPhone)', '10.0.0.1', now(), now()),
  ('30000000-0000-4000-8000-0000000000a2', :alice, 'Mozilla/5.0 (Macintosh)', '10.0.0.2', now(), now()),
  ('30000000-0000-4000-8000-0000000000b1', :bob, 'curl', '10.0.0.3', now(), now());
set role service_role;
select tests.ok((select count(*) from public.auth_sessions_for(:alice)) = 2, 'device list shows only the user''s sessions');
select tests.ok(not public.auth_revoke_session(:alice, '30000000-0000-4000-8000-0000000000b1'), 'cannot sign out another user''s device');
select tests.ok(public.auth_revoke_session(:alice, '30000000-0000-4000-8000-0000000000a2'), 'signing out one of your devices works');
select tests.ok((select count(*) from public.auth_sessions_for(:alice)) = 1 and (select count(*) from public.auth_sessions_for(:bob)) = 1,
                'signing out one device removes only that session');
reset role;

-- K. cancelling a pending email change (server, scoped to the validated user id)
update auth.users set email_change = 'alice.new@example.com', email_change_token_new = 'x', email_change_sent_at = now() where id = :alice;
update auth.users set email_change = 'bob.new@example.com', email_change_token_new = 'y' where id = :bob;
insert into auth.one_time_tokens (user_id, token_type, token_hash, relates_to) values
  (:alice, 'email_change_token_new', 'h1', 'alice.new@example.com'),
  (:alice, 'recovery_token', 'h2', 'alice@example.com'),
  (:bob, 'email_change_token_new', 'h3', 'bob.new@example.com');
set role authenticated;
select tests.throws($$select public.auth_cancel_email_change('00000000-0000-4000-8000-00000000000a')$$, 'permission denied', 'users cannot call the email-change cancel directly');
reset role;
set role service_role;
select tests.ok(public.auth_cancel_email_change(:alice), 'cancelling a pending email change works');
select tests.ok(not public.auth_cancel_email_change(:alice), 'nothing left to cancel the second time');
reset role;
select tests.ok((select email_change from auth.users where id = :alice) = '' and (select email_change_sent_at from auth.users where id = :alice) is null
            and (select count(*) from auth.one_time_tokens where user_id = :alice) = 1, 'cancel clears only the email-change link');
select tests.ok((select email_change from auth.users where id = :bob) = 'bob.new@example.com'
            and (select count(*) from auth.one_time_tokens where user_id = :bob) = 1, 'cancel leaves other users alone');

-- L. signup abuse guard (step 2.4): per-IP / per-device daily limits, admin-only log
\set dave '\'00000000-0000-4000-8000-00000000000d\''
set role service_role;
select tests.ok((select bool_and(allowed) from (select (public.signup_attempt('203.0.113.7', 'dev-aaaaaaaaaaaaaaaa' || i, 'email')).allowed from generate_series(1, 3) i) s),
                'three signups from one IP in a day are allowed');
select tests.ok(not (select allowed from public.signup_attempt('203.0.113.7', 'dev-bbbbbbbbbbbbbbbbbb', 'email')), 'the fourth signup from the same IP is blocked');
select tests.ok((select bool_and(allowed) from (select (public.signup_attempt(('198.51.100.' || i)::inet, 'shared-device-000000', 'google')).allowed from generate_series(1, 2) i) s),
                'two signups from one device are allowed');
select tests.ok(not (select allowed from public.signup_attempt('198.51.100.9', 'shared-device-000000', 'email')), 'a third signup from the same device is blocked');
select tests.ok((select count(*) from public.admin_alerts where kind = 'signup_limit') = 2, 'each blocked network/device raises one admin alert');
reset role;
insert into auth.users (id, email) values (:dave, 'dave@test.local');
set role service_role;
select public.signup_link_user((select id from public.signup_events where not allowed and ip = '203.0.113.7' limit 1), :dave);
select tests.ok(public.signup_flagged(:dave) and not public.signup_flagged(:bob), 'a blocked signup flags only that account (no welcome gift)');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', false);
set role authenticated;
select tests.ok((select count(*) from public.signup_events) = 0, 'users cannot read the signup log');
select tests.ok((select count(*) from public.model_routes) = 0, 'users cannot read provider routes');
select tests.throws($$select public.signup_attempt('1.2.3.4', 'x-device-000000000', 'email')$$, 'permission denied', 'users cannot call the signup guard');
select tests.throws($$select public.start_generation('00000000-0000-4000-8000-00000000000a', 'image.create', 'flux-schnell', 'x', null, '{}', '[]', null, 1, 0, 'replicate', 9, 60, 'x', false)$$,
                    'permission denied', 'users cannot start a generation directly');
select tests.throws($$select public.finish_generation('10000000-0000-4000-8000-0000000000a1', 'succeeded', '[]', null, 0, '[]')$$, 'permission denied', 'users cannot finish a generation');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', false);
set role authenticated;
select tests.ok((select count(*) from public.model_routes where model_slug = 'flux-schnell') >= 1, 'admins can read provider routes');
reset role;

-- M. real generation lifecycle: paused / concurrency / balance / spend cap / capture / refund, exactly once
delete from public.spend_daily;
update public.app_settings set value = '5' where key = 'spend.daily_cap_usd';
set role service_role;
select public.grant_credits(:dave, 20, 'bonus', 'test');
update public.app_settings set value = 'true' where key = 'generation.paused';
select tests.ok((select code from public.start_generation(:dave, 'image.create', 'flux-schnell', 'cat', null, '{}', '[]', null, 1, 0.003, 'replicate', 1, 180, 'img', false)) = 'paused',
                'emergency stop blocks new generations');
update public.app_settings set value = 'false' where key = 'generation.paused';
select tests.ok((select code from public.start_generation(:dave, 'video.create', 'seedance-1-lite', 'x', null, '{}', '[]', null, 50, 0.09, 'replicate', 1, 900, 'vid', false)) = 'insufficient',
                'not enough credits → refused before any spend');
select tests.ok(coalesce((select sum(usd) from public.spend_daily), 0) = 0, 'a refused start reserves no provider budget');
select tests.ok((select code from public.start_generation(:dave, 'image.create', 'flux-schnell', 'cat', null, '{}', '[]', null, 1, 0.003, 'replicate', 1, 180, 'img', false)) = 'ok',
                'a generation starts');
select tests.ok((select code from public.start_generation(:dave, 'image.create', 'flux-schnell', 'cat', null, '{}', '[]', null, 1, 0.003, 'replicate', 1, 180, 'img', false)) = 'concurrency',
                'plan concurrency is enforced');
select tests.ok((select balance from public.wallets where user_id = :dave) = 19 and (select held from public.wallets where user_id = :dave) = 1, 'credits are held at start');
select tests.ok((select usd from public.spend_daily where provider = 'replicate') = 0.003, 'provider budget is reserved at start');
select public.mark_generation_submitted((select id from public.generations where user_id = :dave), 'replicate', 'black-forest-labs/flux-schnell', 'pred_1', '{"a":1}');
select public.update_generation_progress((select id from public.generations where user_id = :dave), 'running', 150);
select tests.ok((select status = 'running' and progress = 99 and external_id = 'pred_1' from public.generations where user_id = :dave), 'progress is clamped below 100 until done');
select tests.ok(public.claim_generation_finish((select id from public.generations where user_id = :dave))
            and not public.claim_generation_finish((select id from public.generations where user_id = :dave)), 'only one worker can claim the finish');
select tests.ok(public.finish_generation((select id from public.generations where user_id = :dave), 'succeeded', '["x"]', null, 0.0029,
                '[{"kind":"image","path":"00000000-0000-4000-8000-00000000000d/g/0.webp","mime":"image/webp","width":1024,"height":1024}]'),
                'a generation finishes');
select tests.ok(not public.finish_generation((select id from public.generations where user_id = :dave), 'failed', null, 'late', null, null),
                'a finished generation cannot finish again (no double refund)');
select tests.ok((select balance from public.wallets where user_id = :dave) = 19 and (select held from public.wallets where user_id = :dave) = 0, 'success captures the hold');
select tests.ok((select usd from public.spend_daily where provider = 'replicate') = 0.0029, 'spend is corrected to the real cost');
select tests.ok((select count(*) from public.assets where user_id = :dave and storage_path like '%/0.webp') = 1, 'the output is registered as the user''s asset');
select tests.ok((select count(*) from public.notifications where user_id = :dave and kind = 'generation_done') = 1, 'the user is notified');
select public.start_generation(:dave, 'video.create', 'seedance-1-lite', 'x', null, '{}', '[]', null, 15, 0.09, 'replicate', 1, 900, 'vid', false);
select tests.ok(public.finish_generation((select id from public.generations where user_id = :dave and tool = 'video.create'), 'failed', null, 'provider error', null, null), 'a failure finishes');
select tests.ok((select balance from public.wallets where user_id = :dave) = 19 and (select held from public.wallets where user_id = :dave) = 0, 'failure refunds the credits automatically');
select tests.ok((select usd from public.spend_daily where provider = 'replicate') = 0.0029, 'failure gives the reserved budget back');
select tests.ok((select count(*) from public.notifications where user_id = :dave and kind = 'generation_failed') = 1, 'the user is told about the failure');
reset role;
update public.app_settings set value = '0.05' where key = 'spend.daily_cap_usd';
set role service_role;
select tests.ok((select code from public.start_generation(:dave, 'video.create', 'seedance-1-lite', 'x', null, '{}', '[]', null, 15, 0.09, 'replicate', 1, 900, 'vid', false)) = 'spend_cap',
                'the daily provider cap stops generation');
select tests.ok((select balance from public.wallets where user_id = :dave) = 19 and (select held from public.wallets where user_id = :dave) = 0
            and (select count(*) from public.generations where user_id = :dave) = 2, 'a capped start holds nothing and creates nothing');
select tests.ok((select count(*) from public.admin_alerts where kind = 'spend_cap_reached') >= 1, 'the admin is alerted at the cap');
reset role;
update public.app_settings set value = '5' where key = 'spend.daily_cap_usd';
delete from public.spend_daily;
delete from auth.users where id = :dave;

-- N. scheduled jobs: only the database itself calls the site; no secret → nothing is sent
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', false);
select tests.throws($$select private.call_site_cron('/api/cron/generations')$$, 'permission denied', 'users cannot trigger site cron calls');
set role anon;
select tests.throws($$select private.call_site_cron('/api/cron/generations')$$, 'permission denied', 'anon cannot trigger site cron calls');
reset role;
select tests.throws($$select private.call_site_cron('/api/admin/users')$$, 'path_not_allowed', 'cron calls are limited to the three cron routes');
select tests.ok(private.call_site_cron('/api/cron/generations') is null, 'without a Vault secret the cron call is skipped');
select tests.ok((select value #>> '{}' from public.app_settings where key = 'cron.base_url') like 'https://%', 'cron target is an https URL setting');

-- O. admin user tools: service role only, admin actor only, reason required, daily grant cap, audited
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', false);
select tests.throws($$select * from public.admin_grant_credits('00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000b', 5, 'test grant')$$, 'permission denied', 'even an admin cannot call the grant function from the browser');
select tests.throws($$select * from public.admin_list_users('', '', '', '', 1, 20)$$, 'permission denied', 'users cannot list accounts');
select tests.throws($$select public.admin_set_plan('00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000b', 'pro', 'comp')$$, 'permission denied', 'users cannot change plans');
set role anon;
select tests.throws($$select public.admin_set_status('00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000b', 'banned', 'spam')$$, 'permission denied', 'anon cannot change account status');
reset role;
set role service_role;
select tests.ok((select code from public.admin_grant_credits(:bob, :alice, 5, 'not an admin')) = 'forbidden', 'only an admin actor can grant');
select tests.ok((select code from public.admin_grant_credits(:carol, :bob, 5, 'x')) = 'reason_required', 'a written reason is required');
select tests.ok((select code from public.admin_grant_credits(:carol, :bob, 0, 'zero')) = 'invalid_amount', 'zero is refused');
select tests.ok((select code from public.admin_grant_credits(:carol, :bob, 30, 'support goodwill', 50)) = 'ok', 'a grant under the cap works');
select tests.ok((select code from public.admin_grant_credits(:carol, :bob, 30, 'support goodwill again', 50)) = 'daily_cap', 'the daily cap stops the next grant');
select tests.ok((select count(*) from public.admin_alerts where kind = 'admin_grant_cap') = 1, 'hitting the cap alerts the admins');
select tests.ok((select code from public.admin_grant_credits(:carol, :bob, -10, 'correction', 50)) = 'ok', 'a deduction is not limited by the grant cap');
select tests.ok((select count(*) from public.admin_audit_log where action = 'credits.adjust' and target_id = :bob::text) = 2, 'every grant and deduction is audited');
select tests.ok((select count(*) from public.admin_list_users('', '', 'pro', '', 1, 20)) >= 1, 'the admin list filters by plan');
select tests.ok(public.admin_set_plan(:carol, :alice, 'pro', 'staging comp') = 'ok', 'an admin can switch a plan without Stripe');
select tests.ok((select plan_id from public.subscriptions where user_id = :alice) = 'pro', 'the new plan is saved');
select tests.ok((select count(*) from public.admin_audit_log where action = 'user.plan' and target_id = :alice::text) = 1, 'the plan change is audited');
select tests.ok(public.admin_set_plan(:carol, :alice, 'free', 'x') = 'reason_required', 'a plan change needs a reason');
select tests.ok(public.admin_set_status(:carol, :carol, 'banned', 'self') = 'cannot_change_self', 'an admin cannot ban themselves');
select tests.ok(public.admin_set_status(:carol, :bob, 'suspended', 'chargeback review') = 'ok', 'an admin can suspend a user');
select tests.ok((select status from public.profiles where user_id = :bob) = 'suspended', 'the suspension is saved');
select tests.ok(public.admin_set_status(:carol, :bob, 'active', null) = 'ok', 'reactivation needs no reason');
reset role;
update public.subscriptions set plan_id = 'free' where user_id = :alice;

-- brand kits («المخ الواحد»): only the owner reads or writes their kit
reset role;
insert into public.brand_kits (user_id, name, colors) values (:alice, 'Alice Co', '{#112233}');
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', false);
select tests.ok((select count(*) from public.brand_kits) = 1, 'the owner sees their brand kit');
update public.brand_kits set tone = 'warm' where user_id = :alice;
select tests.ok((select tone from public.brand_kits where user_id = :alice) = 'warm', 'the owner can edit their brand kit');
select tests.throws($$insert into public.brand_kits (user_id, colors) values ('00000000-0000-4000-8000-00000000000a', '{red}')$$, 'violates', 'colours must be #rrggbb');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', false);
select tests.ok((select count(*) from public.brand_kits) = 0, 'another user cannot see the kit');
update public.brand_kits set tone = 'hacked' where user_id = :alice;
select tests.throws($$insert into public.brand_kits (user_id, name) values ('00000000-0000-4000-8000-00000000000a', 'x')$$, 'row-level security', 'another user cannot write a kit for someone else');
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select tests.ok((select count(*) from public.brand_kits) = 0, 'anon cannot read brand kits');
reset role;
select tests.ok((select tone from public.brand_kits where user_id = :alice) = 'warm', 'the other user''s update changed nothing');

-- subtitle tracks (video editor): the owner reads; nobody writes from the client (the server writes with the service role)
reset role;
insert into public.generations (id, user_id, tool, cost, status) values ('00000000-0000-4000-8000-0000000005b1', :alice, 'edit.subtitles', 1, 'succeeded');
insert into public.subtitle_tracks (generation_id, user_id, cues) values ('00000000-0000-4000-8000-0000000005b1', :alice, '[{"start":0,"end":1,"text":"مرحبا"}]');
select tests.throws($$insert into public.subtitle_tracks (generation_id, user_id, cues) values ('00000000-0000-4000-8000-0000000005b1', '00000000-0000-4000-8000-00000000000a', '{}')$$, 'violates', 'cues must be an array');
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', false);
select tests.ok((select count(*) from public.subtitle_tracks) = 1, 'the owner sees their subtitles');
select tests.throws($$insert into public.subtitle_tracks (generation_id, user_id) values ('00000000-0000-4000-8000-0000000005b1', '00000000-0000-4000-8000-00000000000a')$$, 'row-level security', 'the owner cannot write subtitles from the client');
update public.subtitle_tracks set cues = '[]' where user_id = :alice;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', false);
select tests.ok((select count(*) from public.subtitle_tracks) = 0, 'another user cannot see the subtitles');
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select tests.ok((select count(*) from public.subtitle_tracks) = 0, 'anon cannot read subtitles');
reset role;
select tests.ok((select jsonb_array_length(cues) from public.subtitle_tracks where user_id = :alice) = 1, 'client updates changed nothing');

-- account deletion removes the user's data (cascade) without breaking admin history
delete from auth.users where id = :carol;
select tests.ok((select count(*) from public.admin_audit_log where action = 'credits.adjust' and target_id = :alice::text) = 1
            and (select actor_id from public.admin_audit_log where action = 'credits.adjust' and target_id = :alice::text) is null, 'deleting an admin keeps the audit row');
delete from auth.users where id = :alice;
select tests.ok((select count(*) from public.wallets where user_id = :alice) = 0
            and (select count(*) from public.generations where user_id = :alice) = 0
            and (select count(*) from public.projects where user_id = :alice) = 0, 'account deletion removes all of the user''s rows');

select count(*) as passed from tests.passed \gset
\echo RLS tests passed: :passed
