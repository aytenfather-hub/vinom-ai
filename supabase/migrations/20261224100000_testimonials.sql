-- Real reviews from real customers (owner decision, December 2026). The six example quotes on the home page are
-- removed; the section shows only reviews a customer wrote, agreed to publish, and an admin approved.
--
--   testimonials        one review per account: stars 1-5, optional text, first name + job as the customer wrote
--                       them, the publish consent, the admin's decision, and whether the review reward was given.
--   testimonial_prompts when the "rate VINOM" window was last shown (at most once every 5 successful generations).
--   submit_testimonial  saves a review and, in the same transaction, gives the one-time reward when every rule
--                       holds: switch reviews.reward on, a written text, at least one successful generation,
--                       never rewarded before, and fewer than p_reward_cap rewards given in total (first 100).
--                       The reward is a 'bonus' ledger row with ref review:<user> (unique: once per person).
--
-- Additive only: two new tables, one new index on credit_ledger, three new functions, one new switch (off).

create table if not exists public.testimonials (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null unique references auth.users(id) on delete cascade,
  stars         smallint not null check (stars between 1 and 5),
  text          text check (text is null or char_length(text) <= 600),
  display_name  text not null check (char_length(display_name) between 1 and 40),
  role          text check (role is null or char_length(role) <= 60),
  consent       boolean not null default false,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reward_given  boolean not null default false,
  locale        text check (locale in ('ar', 'en')),
  source        text check (source in ('prompt', 'section', 'account')),
  reviewed_by   uuid references auth.users(id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
comment on table public.testimonials is 'Customer reviews. Shown publicly only when status = approved and consent = true. The text is never edited by staff.';
create index if not exists testimonials_public_idx on public.testimonials (created_at desc) where status = 'approved' and consent;
create index if not exists testimonials_status_idx on public.testimonials (status, created_at desc);

alter table public.testimonials enable row level security;
drop policy if exists testimonials_read_own on public.testimonials;
create policy testimonials_read_own on public.testimonials for select using (user_id = (select auth.uid()) or (select private.is_admin()));
-- no insert/update/delete policies: writes go through the server (service role) only

create table if not exists public.testimonial_prompts (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  last_gen_count int not null,
  shown_count    int not null default 1,
  last_shown_at  timestamptz not null default now()
);
alter table public.testimonial_prompts enable row level security;
drop policy if exists testimonial_prompts_admin_read on public.testimonial_prompts;
create policy testimonial_prompts_admin_read on public.testimonial_prompts for select using ((select private.is_admin()));

-- a review reward can be written once per person, whatever happens in the code
create unique index if not exists credit_ledger_review_once on public.credit_ledger (ref) where kind = 'bonus' and ref like 'review:%';

-- Should the "rate VINOM" window open now? True on the first successful generation, then again only after
-- p_every more; never for someone who already left a review. Records the showing (one call = one showing).
create or replace function public.testimonial_prompt_due(p_user uuid, p_every int default 5)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_n int; v_last int;
begin
  if exists (select 1 from public.testimonials where user_id = p_user) then return false; end if;
  select count(*) into v_n from public.generations where user_id = p_user and status = 'succeeded';
  if v_n = 0 then return false; end if;
  select last_gen_count into v_last from public.testimonial_prompts where user_id = p_user for update;
  if not found then
    insert into public.testimonial_prompts (user_id, last_gen_count) values (p_user, v_n) on conflict (user_id) do nothing;
    return found;
  end if;
  if v_n - v_last < greatest(coalesce(p_every, 5), 1) then return false; end if;
  update public.testimonial_prompts set last_gen_count = v_n, shown_count = shown_count + 1, last_shown_at = now() where user_id = p_user;
  return true;
end $$;

-- Returns: code ('ok' | 'already' | 'invalid'), rewarded (credits given now, 0 if none), id.
create or replace function public.submit_testimonial(
  p_user uuid, p_stars int, p_text text, p_name text, p_role text, p_consent boolean, p_locale text, p_source text,
  p_reward_on boolean, p_reward_amount int, p_reward_cap int, p_min_text int default 10)
returns table (code text, rewarded int, id uuid)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_id uuid; v_text text := nullif(trim(coalesce(p_text, '')), ''); v_given int; v_gens int;
begin
  if p_stars is null or p_stars < 1 or p_stars > 5 or coalesce(char_length(trim(p_name)), 0) < 1 or p_consent is not true then
    return query select 'invalid'::text, 0, null::uuid; return;
  end if;
  -- one lock for every reward decision, so two reviews at the same moment can never pass the cap together
  perform pg_advisory_xact_lock(hashtext('vinom.testimonial_reward'));
  if exists (select 1 from public.testimonials t where t.user_id = p_user) then
    return query select 'already'::text, 0, null::uuid; return;
  end if;
  insert into public.testimonials (user_id, stars, text, display_name, role, consent, locale, source)
       values (p_user, p_stars, left(v_text, 600), left(trim(p_name), 40), nullif(left(trim(coalesce(p_role, '')), 60), ''), true,
               case when p_locale in ('ar', 'en') then p_locale end, case when p_source in ('prompt', 'section', 'account') then p_source end)
    returning testimonials.id into v_id;

  if p_reward_on and p_reward_amount > 0 and char_length(coalesce(v_text, '')) >= coalesce(p_min_text, 10) then
    select count(*) into v_gens from public.generations g where g.user_id = p_user and g.status = 'succeeded';
    select count(*) into v_given from public.testimonials t where t.reward_given;
    if v_gens > 0 and v_given < p_reward_cap
       and not exists (select 1 from public.credit_ledger l where l.kind = 'bonus' and l.ref = 'review:' || p_user::text) then
      perform public.grant_credits(p_user, p_reward_amount, 'bonus', 'Thank-you for your review', 'review:' || p_user::text, null);
      update public.testimonials t set reward_given = true where t.id = v_id;
      return query select 'ok'::text, p_reward_amount, v_id; return;
    end if;
  end if;
  return query select 'ok'::text, 0, v_id;
end $$;

-- How many review rewards were given (the admin counter "n of 100", and whether the invite still offers credits).
create or replace function public.testimonial_rewards_given()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.testimonials where reward_given
$$;

revoke all on function public.testimonial_prompt_due(uuid, int) from public, anon, authenticated;
revoke all on function public.submit_testimonial(uuid, int, text, text, text, boolean, text, text, boolean, int, int, int) from public, anon, authenticated;
revoke all on function public.testimonial_rewards_given() from public, anon, authenticated;
grant execute on function public.testimonial_prompt_due(uuid, int) to service_role;
grant execute on function public.submit_testimonial(uuid, int, text, text, text, boolean, text, text, boolean, int, int, int) to service_role;
grant execute on function public.testimonial_rewards_given() to service_role;

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('reviews.reward', 'Reviews: 5 free credits for a written review, once per person, first 100 reviews only (stops by itself)', false, 100)
on conflict (key) do nothing;
