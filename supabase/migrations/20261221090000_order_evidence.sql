-- Dispute evidence (chargebacks): who accepted which Terms when and from where, the exact immediate-access consent
-- for every order, the Stripe receipt, and the first time each order's credits were used.
--
-- STRICTLY ADDITIVE: new tables, new columns (nullable), new functions and new triggers only. No existing row is
-- changed or removed. Safe to apply on the shared production database.
--
-- RETENTION: every row in legal_consents, order_consents and order_first_use (and billing_orders / billing_documents)
-- is kept for 6 YEARS from its creation (UK limitation period for contract claims + HMRC record keeping). They are
-- append-only: no UPDATE/DELETE policy for anyone and a trigger that rejects UPDATE/DELETE even for the service role.
-- user_id is a plain uuid with NO foreign key to auth.users, so deleting / purging an account never removes them.
-- Removing rows older than 6 years needs a reviewed migration that disables the trigger for that one statement.

-- 0) The one immutability rule for every evidence table
create or replace function public.evidence_immutable() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'evidence records are append-only (kept 6 years): % on % is not allowed', tg_op, tg_table_name using errcode = 'P0001';
end $$;

-- 1) Acceptance of the Terms and the Privacy Policy (sign-up by email, or first sign-in with Google/Apple)
create table if not exists public.legal_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, -- no FK on purpose: kept after the account is deleted
  source text not null check (source in ('signup_email', 'signup_oauth')),
  terms_version text not null check (char_length(terms_version) between 1 and 40),
  privacy_version text not null check (char_length(privacy_version) between 1 and 40),
  consent_text text not null check (char_length(consent_text) <= 1000), -- the exact words shown next to the box / button
  locale text not null check (locale in ('en', 'ar')),
  ip text check (ip is null or char_length(ip) <= 64), -- from the request headers on the server, never from the client body
  user_agent text check (user_agent is null or char_length(user_agent) <= 512),
  accepted_at timestamptz not null default now(),
  unique (user_id, source, terms_version)
);
create index if not exists legal_consents_user_idx on public.legal_consents (user_id, accepted_at desc);
alter table public.legal_consents enable row level security;
create policy legal_consents_read on public.legal_consents for select using (user_id = (select auth.uid()) or (select private.is_admin()));
-- writes: service role only (sign-up route, auth callback). No update / delete policy.
drop trigger if exists legal_consents_append_only on public.legal_consents;
create trigger legal_consents_append_only before update or delete on public.legal_consents
  for each row execute function public.evidence_immutable();
comment on table public.legal_consents is 'Terms + Privacy acceptance (version, time, IP, user agent). Append-only, kept 6 years, survives account deletion.';

-- 2) The immediate-access consent of each order, exactly as shown and ticked at checkout
create table if not exists public.order_consents (
  order_id uuid primary key references public.billing_orders(id),
  user_id uuid not null, -- no FK on purpose
  consented_at timestamptz not null,
  consent_checked boolean not null check (consent_checked = true), -- the order cannot exist without the ticked box
  consent_text text not null check (char_length(consent_text) <= 1000), -- the exact sentence next to the box, in the buyer's language
  consent_text_version text not null,
  locale text not null check (locale in ('en', 'ar')),
  terms_version text not null,
  ip text check (ip is null or char_length(ip) <= 64),
  user_agent text check (user_agent is null or char_length(user_agent) <= 512),
  created_at timestamptz not null default now()
);
create index if not exists order_consents_user_idx on public.order_consents (user_id, created_at desc);
alter table public.order_consents enable row level security;
create policy order_consents_read on public.order_consents for select using (user_id = (select auth.uid()) or (select private.is_admin()));
drop trigger if exists order_consents_append_only on public.order_consents;
create trigger order_consents_append_only before update or delete on public.order_consents
  for each row execute function public.evidence_immutable();
comment on table public.order_consents is 'Checkout consent per order (exact text, ticked, terms version, IP, user agent). Append-only, kept 6 years.';

-- 3) First use of each paid order's credits (the moment the 14-day right to cancel ends)
create table if not exists public.order_first_use (
  order_id uuid primary key references public.billing_orders(id),
  user_id uuid not null, -- no FK on purpose
  generation_id uuid not null, -- no FK: generations are removed with the account, this record is not
  first_used_at timestamptz not null, -- when the user started that generation (its credit spend)
  captured_at timestamptz, -- when its credits were captured (the result was delivered)
  tool text,
  model_slug text,
  credits_spent int,
  recorded_at timestamptz not null default now()
);
alter table public.order_first_use enable row level security;
create policy order_first_use_read on public.order_first_use for select using (user_id = (select auth.uid()) or (select private.is_admin()));
drop trigger if exists order_first_use_append_only on public.order_first_use;
create trigger order_first_use_append_only before update or delete on public.order_first_use
  for each row execute function public.evidence_immutable();
comment on table public.order_first_use is 'First credit spend attributed (FIFO) to each paid order. Append-only, kept 6 years.';

-- 4) Orders: the Stripe payment the credits came from, and Stripe's official receipt (Stripe is merchant of record)
alter table public.billing_orders add column if not exists payment_ref text; -- payment_intent (packs) / first invoice (plans) = credit_ledger.ref of the grant
alter table public.billing_orders add column if not exists receipt_url text; -- Stripe's receipt / hosted invoice page
create index if not exists billing_orders_payment_ref_idx on public.billing_orders (payment_ref) where payment_ref is not null;

-- Orders are never deleted, and what the buyer agreed to (amount, product, consent, terms version, time) never changes.
-- Status, payment time, Stripe ids and the receipt link are still filled in by the webhook.
create or replace function public.billing_orders_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'billing orders are kept 6 years and cannot be deleted' using errcode = 'P0001';
  end if;
  if (new.user_id, new.kind, new.plan_id, new."interval", new.pack_id, new.credits, new.amount_minor, new.currency,
      new.immediate_access_consent, new.consent_at, new.consent_text, new.terms_version, new.livemode, new.created_at)
     is distinct from
     (old.user_id, old.kind, old.plan_id, old."interval", old.pack_id, old.credits, old.amount_minor, old.currency,
      old.immediate_access_consent, old.consent_at, old.consent_text, old.terms_version, old.livemode, old.created_at) then
    raise exception 'the agreed terms of an order cannot change' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists billing_orders_guard on public.billing_orders;
create trigger billing_orders_guard before update or delete on public.billing_orders
  for each row execute function public.billing_orders_guard();
comment on table public.billing_orders is 'One row per checkout. Agreed terms immutable, never deleted, kept 6 years (no FK to auth.users).';
comment on table public.billing_documents is 'Order records and refund records (Stripe is merchant of record and issues the official receipt). Immutable, kept 6 years.';

-- 5) First-use attribution (FIFO). Called best-effort by the server after a generation's credits are captured.
--    Credits are consumed oldest-grant-first: a paid order's credits are "first used" by the first captured spend that
--    takes the user's running total of captured spending past everything granted before that order's credits.
--    Refunds of failed generations are not grants (their spend is reversed, not captured). Idempotent; returns rows added.
create or replace function public.record_order_first_use(p_user uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int := 0;
begin
  if p_user is null then return 0; end if;
  -- quick exit for everyone without a paid order still waiting for its first use (almost every call)
  if not exists (
    select 1 from public.billing_orders o
     where o.user_id = p_user and o.status = 'paid'
       and not exists (select 1 from public.order_first_use f where f.order_id = o.id)
  ) then
    return 0;
  end if;
  perform pg_advisory_xact_lock(hashtext('vinom.first_use'), hashtext(p_user::text));

  with grants as (
    select l.kind, l.ref, l.created_at,
           coalesce(sum(l.amount) over (order by l.created_at, l.id rows between unbounded preceding and 1 preceding), 0) as before
      from public.credit_ledger l
     where l.user_id = p_user and l.amount > 0 and l.kind <> 'refund'
  ),
  uses as (
    select x.*, sum(x.amount) over (order by x.at, x.id) as upto
      from (
        select l.id, l.kind, l.ref, -l.amount as amount, l.created_at as started_at, coalesce(h.settled_at, l.created_at) as at, h.settled_at
          from public.credit_ledger l
          left join public.credit_holds h on l.kind = 'spend' and h.generation_id::text = l.ref
         where l.user_id = p_user and l.status = 'settled' and l.amount < 0 and l.kind in ('spend', 'admin_adjust')
      ) x
  ),
  pending as (
    select o.id as order_id, g.before, g.created_at as granted_at
      from public.billing_orders o
      join grants g on g.kind in ('purchase', 'subscription')
                   and g.ref = coalesce(o.payment_ref,
                                        (select d.stripe_ref from public.billing_documents d
                                          where d.order_id = o.id and d.kind = 'invoice' order by d.issued_at limit 1))
     where o.user_id = p_user and o.status = 'paid'
       and not exists (select 1 from public.order_first_use f where f.order_id = o.id)
  ),
  firsts as (
    select distinct on (p.order_id) p.order_id, u.ref, u.started_at, u.settled_at
      from pending p
      join uses u on u.kind = 'spend' and u.upto > p.before and u.at >= p.granted_at
                 and u.ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     order by p.order_id, u.at, u.id
  )
  insert into public.order_first_use (order_id, user_id, generation_id, first_used_at, captured_at, tool, model_slug, credits_spent)
  select f.order_id, p_user, f.ref::uuid, f.started_at, f.settled_at, gen.tool, gen.model_slug, gen.cost
    from firsts f
    left join public.generations gen on gen.id = f.ref::uuid
  on conflict (order_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.record_order_first_use(uuid) from public, anon, authenticated;
grant execute on function public.record_order_first_use(uuid) to service_role;

-- 6) Same MFA rule as every other public table
do $$
declare t text;
begin
  foreach t in array array['legal_consents', 'order_consents', 'order_first_use'] loop
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
  end loop;
end $$;
