-- Failed/canceled generations: nothing was spent, so spend_usd = 0 (the day's reserved budget is already given back).
create or replace function public.finish_generation(p_gen uuid, p_status public.gen_status, p_outputs jsonb, p_error text,
                                                    p_actual_usd numeric, p_assets jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.generations;
begin
  if p_status not in ('succeeded', 'failed', 'canceled') then raise exception 'invalid_status'; end if;
  update public.generations
     set status = p_status,
         outputs = case when p_status = 'succeeded' then coalesce(p_outputs, '[]') else outputs end,
         error = case when p_status = 'succeeded' then null else left(p_error, 500) end,
         progress = case when p_status = 'succeeded' then 100 else progress end,
         provider_usd = case when p_status = 'succeeded' then coalesce(p_actual_usd, spend_usd) else 0 end,
         finished_at = now(), finishing_at = null
   where id = p_gen and status in ('queued', 'running')
   returning * into g;
  if not found then return false; end if;

  if p_status = 'succeeded' then
    perform public.capture_credits(p_gen);
    perform public.adjust_spend(coalesce(g.spend_provider, g.provider_id), -g.spend_usd, g.spend_day);
    perform public.adjust_spend(g.provider_id, coalesce(p_actual_usd, g.spend_usd), g.spend_day);
    insert into public.assets (user_id, kind, source, generation_id, name, storage_path, mime_type, width, height, duration_sec, size_bytes)
    select g.user_id, (a->>'kind')::public.media_kind, 'generation', g.id,
           left(coalesce(nullif(btrim(g.prompt), ''), g.tool), 48),
           a->>'path', a->>'mime', nullif(a->>'width', '')::int, nullif(a->>'height', '')::int,
           nullif(a->>'durationSec', '')::numeric, nullif(a->>'sizeBytes', '')::bigint
      from jsonb_array_elements(coalesce(p_assets, '[]')) a;
    insert into public.notifications (user_id, kind, title, body, href)
         values (g.user_id, 'generation_done', 'generation_done', coalesce(g.model_slug, g.tool), '/app/history?focus=' || g.id);
  else
    perform public.release_credits(p_gen, case when p_status = 'canceled' then 'canceled' else 'generation failed' end);
    perform public.adjust_spend(coalesce(g.spend_provider, g.provider_id), -g.spend_usd, g.spend_day);
    update public.generations set spend_usd = 0 where id = p_gen;
    if p_status = 'failed' then
      insert into public.notifications (user_id, kind, title, body, href)
           values (g.user_id, 'generation_failed', 'generation_failed', g.cost::text, '/app/history?focus=' || g.id);
    end if;
  end if;
  return true;
end $$;

revoke all on function public.finish_generation(uuid, public.gen_status, jsonb, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.finish_generation(uuid, public.gen_status, jsonb, text, numeric, jsonb) to service_role;
update public.generations set spend_usd = 0 where status in ('failed', 'canceled') and spend_usd <> 0;
