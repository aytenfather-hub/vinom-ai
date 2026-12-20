-- =====================================================================================
-- Dispute evidence (20261221090000_order_evidence.sql): FIFO first-use attribution, append-only evidence
-- tables, the billing_orders guard, and RLS. Run by scripts/db-test-local.sh after every migration, on a
-- throwaway local Postgres. Any failed assertion aborts the run.
-- =====================================================================================
\pset tuples_only on
\pset format unaligned
\set u   '\'00000000-0000-4000-8000-0000000000f1\''
\set u2  '\'00000000-0000-4000-8000-0000000000f2\''
\set o1  '\'40000000-0000-4000-8000-000000000001\''
\set o2  '\'40000000-0000-4000-8000-000000000002\''

create schema if not exists tev;
create table tev.passed (n serial, label text);
grant usage on schema tev to anon, authenticated, service_role;
grant insert on tev.passed to anon, authenticated, service_role;
grant usage on sequence tev.passed_n_seq to anon, authenticated, service_role;
create function tev.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  insert into tev.passed (label) values (label);
end $$;
create function tev.throws(stmt text, pattern text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm ilike '%' || pattern || '%' then insert into tev.passed (label) values (label); return; end if;
    raise exception 'FAIL: % (wrong error: %)', label, sqlerrm;
  end;
  raise exception 'FAIL: % (no error raised)', label;
end $$;
-- one successful generation of p_cost credits (start → finish succeeded = captured)
create function tev.gen(p_user uuid, p_cost int, p_ok boolean default true) returns uuid language plpgsql as $$
declare r record;
begin
  select * into r from public.start_generation(p_user, 'image.create', 'flux-schnell', 'evidence test', null, '{}', '[]', null, p_cost, 0.001, 'replicate', 1000, 180, 'test', false);
  if r.code <> 'ok' then raise exception 'start_generation: %', r.code; end if;
  perform pg_sleep(0.002); -- distinct timestamps keep the FIFO order deterministic
  perform public.finish_generation(r.generation_id, case when p_ok then 'succeeded' else 'failed' end::public.gen_status, '[]', null, 0, '[]');
  perform pg_sleep(0.002);
  return r.generation_id;
end $$;
grant execute on all functions in schema tev to service_role;

insert into auth.users (id, email) values (:u, 'buyer@test.local'), (:u2, 'other@test.local');

set role service_role;

-- 10 free credits first, then spend 4 of them
select public.grant_credits(:u, 10, 'bonus', 'welcome');
select pg_sleep(0.002);
select tev.gen(:u, 4);

-- order 1: a pack of 100 credits, paid (payment_ref = the grant's ledger ref)
insert into public.billing_orders (id, user_id, kind, pack_id, credits, amount_minor, immediate_access_consent, consent_at, consent_text, terms_version, status, paid_at, payment_ref)
values (:o1, :u, 'credits', 'pack-100', 100, 500, true, now(), 'ia | en | I request immediate access…', '2026-12-20', 'paid', now(), 'pi_one');
insert into public.order_consents (order_id, user_id, consented_at, consent_checked, consent_text, consent_text_version, locale, terms_version, ip, user_agent)
values (:o1, :u, now(), true, 'I request immediate access…', 'ia-2026-12-20', 'en', '2026-12-20', '203.0.113.9', 'UA');
select public.grant_credits(:u, 100, 'purchase', 'Credits · 100', 'pi_one');
select pg_sleep(0.002);

select tev.ok(public.record_order_first_use(:u) = 0, 'no use yet: the 4 spent came from the free credits');
select tev.gen(:u, 5);
select tev.ok(public.record_order_first_use(:u) = 0, '9 of 10 free credits used: the order is still untouched');
select tev.gen(:u, 3, false);
select tev.ok(public.record_order_first_use(:u) = 0, 'a failed (refunded) generation is not a use');
select tev.gen(:u, 2) as g4 \gset
select tev.ok(public.record_order_first_use(:u) = 1, 'the spend that crosses the free credits is the first use of order 1');
select tev.ok((select generation_id from public.order_first_use where order_id = :o1) = :'g4'::uuid, 'first use points at that generation');
select tev.ok((select first_used_at = (select created_at from public.credit_ledger where ref = :'g4' and kind = 'spend') and captured_at is not null and tool = 'image.create' and credits_spent = 2
                 from public.order_first_use where order_id = :o1), 'first use time = when that generation started; captured time and tool kept');
select tev.ok(public.record_order_first_use(:u) = 0, 'idempotent: a second call adds nothing');
select tev.gen(:u, 1);
select tev.ok(public.record_order_first_use(:u) = 0 and (select generation_id from public.order_first_use where order_id = :o1) = :'g4'::uuid, 'later spends never move the first use');

-- order 2: paid but its credits sit behind the rest of order 1 (FIFO)
insert into public.billing_orders (id, user_id, kind, pack_id, credits, amount_minor, immediate_access_consent, consent_at, consent_text, terms_version, status, paid_at, payment_ref)
values (:o2, :u, 'credits', 'pack-50', 50, 300, true, now(), 'ia | en | …', '2026-12-20', 'paid', now(), 'pi_two');
select public.grant_credits(:u, 50, 'purchase', 'Credits · 50', 'pi_two');
select pg_sleep(0.002);
select tev.gen(:u, 50);
select tev.ok(public.record_order_first_use(:u) = 0, 'order 2 untouched while order 1 still has credits (62 of 110 used)');
select tev.gen(:u, 49) as g7 \gset
select tev.ok(public.record_order_first_use(:u) = 1, 'crossing 110 records the first use of order 2');
select tev.ok((select generation_id from public.order_first_use where order_id = :o2) = :'g7'::uuid, 'order 2 first use points at the crossing generation');
select tev.ok(public.record_order_first_use(:u2) = 0, 'a user without orders exits at once');
select tev.ok(public.record_order_first_use(null) = 0, 'null user is a no-op');

-- append-only evidence, even for the service role
select tev.throws($$update public.order_first_use set first_used_at = now()$$, 'append-only', 'first use cannot be changed');
select tev.throws($$delete from public.order_first_use$$, 'append-only', 'first use cannot be deleted');
select tev.throws($$update public.order_consents set ip = '1.1.1.1'$$, 'append-only', 'checkout consent cannot be changed');
select tev.throws($$delete from public.order_consents$$, 'append-only', 'checkout consent cannot be deleted');
insert into public.legal_consents (user_id, source, terms_version, privacy_version, consent_text, locale, ip, user_agent)
values (:u, 'signup_email', '2026-12-20', '2026-12-20', 'I''m 18 or older, and I agree to the Terms of Service and the Privacy Policy.', 'en', '203.0.113.9', 'UA');
select tev.throws($$insert into public.legal_consents (user_id, source, terms_version, privacy_version, consent_text, locale) values ('00000000-0000-4000-8000-0000000000f1', 'signup_email', '2026-12-20', '2026-12-20', 'x', 'en')$$, 'duplicate', 'one acceptance per user, source and version');
select tev.throws($$update public.legal_consents set ip = null$$, 'append-only', 'sign-up consent cannot be changed');
select tev.throws($$delete from public.legal_consents$$, 'append-only', 'sign-up consent cannot be deleted');
select tev.throws($$insert into public.order_consents (order_id, user_id, consented_at, consent_checked, consent_text, consent_text_version, locale, terms_version) values ('40000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000f1', now(), false, 'x', 'v', 'en', 'v')$$, 'check', 'an unticked box cannot be stored as consent');

-- billing_orders: status and Stripe links still move, the agreed terms and the row itself never do
update public.billing_orders set receipt_url = 'https://pay.stripe.com/receipts/x', status = 'paid' where id = :o1;
select tev.ok((select receipt_url from public.billing_orders where id = :o1) = 'https://pay.stripe.com/receipts/x', 'webhook can still store the receipt link');
select tev.throws($$update public.billing_orders set amount_minor = 1 where id = '40000000-0000-4000-8000-000000000001'$$, 'cannot change', 'the agreed price cannot change');
select tev.throws($$update public.billing_orders set consent_text = 'x' where id = '40000000-0000-4000-8000-000000000001'$$, 'cannot change', 'the consent words cannot change');
select tev.throws($$delete from public.billing_orders where id = '40000000-0000-4000-8000-000000000001'$$, 'cannot be deleted', 'orders cannot be deleted');
reset role;

-- deleting the account keeps every evidence row (no FK to auth.users)
delete from auth.users where id = :u;
select tev.ok((select count(*) from public.legal_consents where user_id = :u) = 1
          and (select count(*) from public.order_consents where user_id = :u) = 1
          and (select count(*) from public.order_first_use where user_id = :u) = 2
          and (select count(*) from public.billing_orders where user_id = :u) = 2, 'evidence survives account deletion');

-- RLS: users read only their own evidence and write nothing; the function is service-role only
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', false);
select tev.ok((select count(*) from public.legal_consents) = 0 and (select count(*) from public.order_consents) = 0 and (select count(*) from public.order_first_use) = 0, 'other users see none of it');
select tev.throws($$insert into public.legal_consents (user_id, source, terms_version, privacy_version, consent_text, locale) values ('00000000-0000-4000-8000-0000000000f2', 'signup_email', 'x', 'x', 'x', 'en')$$, 'row-level security', 'users cannot write their own consent rows');
select tev.throws($$select public.record_order_first_use('00000000-0000-4000-8000-0000000000f2')$$, 'permission denied', 'users cannot call the attribution function');
reset role;
select set_config('request.jwt.claims', '', false);

select format('✓ %s order-evidence assertions passed', count(*)) from tev.passed;
