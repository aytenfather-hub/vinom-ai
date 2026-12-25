-- "Rate VINOM" window: at most once every 7 days (and still at least 5 new successful generations), never after a
-- review. Additive: a new function; the old testimonial_prompt_due stays as it was (used when the switch is off).
create or replace function public.testimonial_prompt_due_weekly(p_user uuid, p_every integer default 5, p_days integer default 7)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare v_n int; v_last int; v_at timestamptz;
begin
  if exists (select 1 from public.testimonials where user_id = p_user) then return false; end if;
  select count(*) into v_n from public.generations where user_id = p_user and status = 'succeeded';
  if v_n = 0 then return false; end if;
  select last_gen_count, last_shown_at into v_last, v_at from public.testimonial_prompts where user_id = p_user for update;
  if not found then
    insert into public.testimonial_prompts (user_id, last_gen_count, last_shown_at) values (p_user, v_n, now()) on conflict (user_id) do nothing;
    return found;
  end if;
  if v_n - v_last < greatest(coalesce(p_every, 5), 1) then return false; end if;
  if v_at is not null and v_at > now() - make_interval(days => greatest(coalesce(p_days, 7), 1)) then return false; end if;
  update public.testimonial_prompts set last_gen_count = v_n, shown_count = shown_count + 1, last_shown_at = now() where user_id = p_user;
  return true;
end $function$;
revoke all on function public.testimonial_prompt_due_weekly(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.testimonial_prompt_due_weekly(uuid, integer, integer) to service_role;

insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('reviews.prompt_weekly', '"Rate VINOM" window at most once every 7 days, never after a review. Off = every 5 successes', true, 100)
on conflict (key) do nothing;
