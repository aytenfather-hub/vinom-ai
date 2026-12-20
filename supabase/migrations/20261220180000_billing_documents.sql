-- Billing: orders (with the immediate-access consent), immutable invoices and credit notes with gap-free
-- yearly numbering (VIN-2026-000001 / VCN-2026-000001), the customer's optional billing details, and a
-- log of reminder emails. Additive only. No VAT anywhere (Rival Shop Ltd is not VAT-registered).

-- 1) The customer's own billing details (shown on future invoices; never rewrites issued ones)
create table if not exists public.billing_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) <= 120),
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  company_name text check (company_name is null or char_length(company_name) <= 160),
  company_address text check (company_address is null or char_length(company_address) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.billing_profiles enable row level security;
create policy billing_profiles_own_read on public.billing_profiles for select using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy billing_profiles_own_insert on public.billing_profiles for insert with check (user_id = (select auth.uid()));
create policy billing_profiles_own_update on public.billing_profiles for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 2) Orders: one row per checkout. Price is computed on the server; the consent is stored with its time.
create table if not exists public.billing_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, -- no FK: financial records outlive a deleted account (kept for the legal retention period)
  kind text not null check (kind in ('subscription', 'credits')),
  plan_id public.plan_id,
  interval public.billing_interval,
  pack_id text,
  credits int not null default 0 check (credits >= 0),
  amount_minor int not null check (amount_minor > 0),
  currency text not null default 'USD' check (currency in ('USD', 'GBP', 'EUR')),
  immediate_access_consent boolean not null,
  consent_at timestamptz not null,
  consent_text text not null,
  terms_version text not null,
  stripe_session_id text unique,
  livemode boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'failed')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (immediate_access_consent = true),
  check ((kind = 'subscription' and plan_id is not null and interval is not null) or (kind = 'credits' and pack_id is not null))
);
create index if not exists billing_orders_user_idx on public.billing_orders (user_id, created_at desc);
alter table public.billing_orders enable row level security;
create policy billing_orders_own_read on public.billing_orders for select using (user_id = (select auth.uid()) or (select private.is_admin()));
-- writes: service role only (server routes and the Stripe webhook)

-- 3) Invoices and credit notes. Immutable once issued (trigger below). Snapshot = what the PDF shows.
create table if not exists public.billing_documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('invoice', 'credit_note')),
  number text not null unique,
  year int not null,
  seq int not null,
  user_id uuid not null, -- no FK on purpose (see billing_orders)
  order_id uuid references public.billing_orders(id),
  original_id uuid references public.billing_documents(id),
  currency text not null,
  total_minor int not null check (total_minor > 0),
  snapshot jsonb not null,
  verify_token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  stripe_ref text unique, -- payment_intent / invoice / refund id: one document per Stripe payment or refund
  livemode boolean not null, -- false = Stripe test mode: own TEST- series, never mixed with real numbers
  issued_at timestamptz not null default now(),
  unique (kind, livemode, year, seq),
  check ((kind = 'credit_note') = (original_id is not null))
);
create index if not exists billing_documents_user_idx on public.billing_documents (user_id, issued_at desc);
alter table public.billing_documents enable row level security;
create policy billing_documents_own_read on public.billing_documents for select using (user_id = (select auth.uid()) or (select private.is_admin()));

create or replace function public.billing_documents_immutable() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'billing documents are immutable: issue a credit note instead' using errcode = 'P0001';
end $$;
drop trigger if exists billing_documents_no_update on public.billing_documents;
create trigger billing_documents_no_update before update or delete on public.billing_documents
  for each row execute function public.billing_documents_immutable();

-- 4) Gap-free counters per kind and year
create table if not exists public.billing_counters (
  kind text not null check (kind in ('invoice', 'credit_note')),
  livemode boolean not null,
  year int not null,
  last int not null default 0,
  primary key (kind, livemode, year)
);
alter table public.billing_counters enable row level security; -- no policies: service role only

-- Issues one document atomically: takes the next number for (kind, year) and inserts the row in the same
-- transaction, so a failure leaves no gap. The same stripe_ref twice returns the existing document.
create or replace function public.issue_billing_document(
  p_kind text, p_livemode boolean, p_user uuid, p_order uuid, p_original uuid, p_currency text, p_total int, p_snapshot jsonb, p_stripe_ref text
) returns public.billing_documents language plpgsql security definer set search_path = '' as $$
declare
  v_year int := extract(year from now() at time zone 'UTC')::int;
  v_seq int;
  v_doc public.billing_documents;
  v_prefix text := (case when p_livemode then '' else 'TEST-' end) || (case p_kind when 'invoice' then 'VIN' else 'VCN' end);
begin
  if p_stripe_ref is not null then
    select * into v_doc from public.billing_documents where stripe_ref = p_stripe_ref;
    if found then return v_doc; end if;
  end if;
  insert into public.billing_counters as c (kind, livemode, year, last) values (p_kind, p_livemode, v_year, 1)
    on conflict (kind, livemode, year) do update set last = c.last + 1
    returning last into v_seq;
  insert into public.billing_documents (kind, number, year, seq, user_id, order_id, original_id, currency, total_minor, snapshot, stripe_ref, livemode)
  values (p_kind, format('%s-%s-%s', v_prefix, v_year, lpad(v_seq::text, 6, '0')), v_year, v_seq, p_user, p_order, p_original, p_currency, p_total,
          p_snapshot, p_stripe_ref, p_livemode)
  returning * into v_doc;
  return v_doc;
end $$;
revoke all on function public.issue_billing_document(text, boolean, uuid, uuid, uuid, text, int, jsonb, text) from public, anon, authenticated;
grant execute on function public.issue_billing_document(text, boolean, uuid, uuid, uuid, text, int, jsonb, text) to service_role;

-- Public verification by opaque token: returns only what proves authenticity, no personal data.
create or replace function public.verify_billing_document(p_token text)
returns table (kind text, number text, issued_at timestamptz, currency text, total_minor int, original_number text, livemode boolean)
language sql security definer set search_path = '' stable as $$
  select d.kind, d.number, d.issued_at, d.currency, d.total_minor, o.number, d.livemode
  from public.billing_documents d left join public.billing_documents o on o.id = d.original_id
  where d.verify_token = p_token and p_token ~ '^[0-9a-f]{36}$';
$$;
revoke all on function public.verify_billing_document(text) from public;
grant execute on function public.verify_billing_document(text) to anon, authenticated, service_role;

-- 5) Reminder emails sent (renewal / trial ending / low credits): one per subscription period
create table if not exists public.billing_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('renewal', 'trial_ending', 'low_credits', 'credits_out')),
  ref text not null,
  sent_at timestamptz not null default now(),
  unique (kind, ref)
);
alter table public.billing_reminders enable row level security;
create policy billing_reminders_admin_read on public.billing_reminders for select using ((select private.is_admin()));

-- 6) Subscription details the pre-purchase box and reminders need (additive columns)
alter table public.subscriptions add column if not exists trial_end timestamptz;
alter table public.subscriptions add column if not exists price_minor int;
alter table public.subscriptions add column if not exists currency text;

-- 7) Same MFA rule as every other public table
do $$
declare t text;
begin
  foreach t in array array['billing_profiles', 'billing_orders', 'billing_documents', 'billing_counters', 'billing_reminders'] loop
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
  end loop;
end $$;
