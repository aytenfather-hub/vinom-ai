-- =====================================================================================
-- VINOM AI — real generation engine (step 2.4).
--   * providers: Replicate (primary), fal (fallback), ElevenLabs (audio), Anthropic (agents) + health
--   * model_routes: which provider runs each model, in priority order (admin-editable)
--   * models + pricing_rules seeded from the code catalog (real names, real costs; admins edit live)
--   * start_generation: paused switch + per-plan concurrency + daily spend cap + credit hold, ONE transaction
--   * finish_generation: capture or refund + spend correction + assets + notification, exactly once
-- =====================================================================================

-- ------------------------------------------------------------------ providers + health
insert into public.providers (id, name, enabled) values
  ('replicate', 'Replicate', true),
  ('elevenlabs', 'ElevenLabs', true)
on conflict (id) do nothing;
update public.providers set enabled = true where id in ('fal', 'anthropic');

alter table public.providers
  add column if not exists unavailable_until timestamptz,
  add column if not exists last_error text,
  add column if not exists last_error_at timestamptz;

-- A provider that is down / out of balance / refuses the key is skipped by the router for a while.
create or replace function public.provider_cooldown(p_provider text, p_seconds int, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.providers
     set unavailable_until = now() + make_interval(secs => greatest(0, p_seconds)),
         last_error = left(p_error, 500), last_error_at = now()
   where id = p_provider;
  perform public.raise_admin_alert('provider_unavailable', 'warning', 'A generation provider is unavailable',
    jsonb_build_object('provider', p_provider, 'error', left(p_error, 300), 'retry_after_sec', p_seconds),
    'provider_unavailable:' || p_provider || ':' || to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24'));
end $$;

-- ------------------------------------------------------------------ routes (model → provider)
create table public.model_routes (
  id                        uuid primary key default gen_random_uuid(),
  model_slug                text not null references public.models(slug) on delete cascade on update cascade,
  provider_id               text not null references public.providers(id),
  provider_model            text not null,
  provider_model_with_image text,
  priority                  int not null default 0,
  versioned                 boolean not null default false,
  enabled                   boolean not null default true,
  updated_at                timestamptz not null default now(),
  unique (model_slug, provider_id)
);
create trigger model_routes_touch before update on public.model_routes for each row execute function public.touch_updated_at();
alter table public.model_routes enable row level security;
create policy model_routes_admin on public.model_routes for all using ((select private.is_admin())) with check ((select private.is_admin()));

-- ------------------------------------------------------------------ generation bookkeeping
alter table public.generations
  add column if not exists provider_model  text,
  add column if not exists provider_meta   jsonb not null default '{}',
  add column if not exists deadline_at     timestamptz,
  add column if not exists finishing_at    timestamptz,
  add column if not exists last_polled_at  timestamptz,
  add column if not exists spend_usd       numeric(10,5) not null default 0,   -- reserved against the daily cap
  add column if not exists spend_provider  text,
  add column if not exists spend_day       date;
create index if not exists generations_deadline_idx on public.generations (deadline_at) where status in ('queued', 'running');

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('audio.clone', 'Voice cloning (ElevenLabs) — needs the owner approval', false, 0),
  ('audio.dub', 'Dubbing (ElevenLabs) — needs the owner approval', false, 0)
on conflict (key) do nothing;

-- Start a generation. Order matters:
--   1. emergency stop  2. plan concurrency (per-user lock)  3. quick balance check (no spend for nothing)
--   4. reserve today's provider budget (returns normally when over the cap, so its admin alert is kept)
--   5. insert the row + hold the credits; if the hold fails the budget reservation is given back.
create or replace function public.start_generation(
  p_user uuid, p_tool text, p_model text, p_prompt text, p_negative text, p_params jsonb, p_inputs jsonb,
  p_project uuid, p_cost int, p_usd numeric, p_provider text, p_concurrency int, p_timeout_sec int,
  p_description text, p_published boolean)
returns table (code text, generation_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_active int;
  v_balance int;
  v_id uuid;
  v_day date := (now() at time zone 'utc')::date;
begin
  if p_cost is null or p_cost <= 0 or p_usd is null or p_usd < 0 then raise exception 'invalid_amount'; end if;
  if coalesce((select value = 'true'::jsonb from public.app_settings where key = 'generation.paused'), false) then
    return query select 'paused'::text, null::uuid; return;
  end if;
  perform pg_advisory_xact_lock(hashtext('vinom.gen'), hashtext(p_user::text));
  select count(*) into v_active from public.generations
   where user_id = p_user and status in ('queued', 'running');
  if v_active >= greatest(1, p_concurrency) then
    return query select 'concurrency'::text, null::uuid; return;
  end if;
  select balance into v_balance from public.wallets where user_id = p_user;
  if coalesce(v_balance, 0) < p_cost then
    return query select 'insufficient'::text, null::uuid; return;
  end if;
  if not public.reserve_spend(p_provider, p_usd) then
    return query select 'spend_cap'::text, null::uuid; return;
  end if;
  begin
    insert into public.generations (user_id, project_id, tool, model_slug, prompt, negative_prompt, params, inputs, cost,
                                    status, provider_id, deadline_at, spend_usd, spend_provider, spend_day, published)
         values (p_user, p_project, p_tool, p_model, coalesce(p_prompt, ''), p_negative, coalesce(p_params, '{}'), coalesce(p_inputs, '[]'),
                 p_cost, 'queued', p_provider, now() + make_interval(secs => greatest(30, p_timeout_sec)), p_usd, p_provider, v_day,
                 coalesce(p_published, false))
      returning id into v_id;
    perform public.reserve_credits(p_user, v_id, p_cost, p_description);
  exception when others then
    perform public.adjust_spend(p_provider, -p_usd, v_day);
    if sqlerrm = 'insufficient_credits' then
      return query select 'insufficient'::text, null::uuid; return;
    end if;
    raise;
  end;
  return query select 'ok'::text, v_id;
end $$;

-- The provider accepted the job.
create or replace function public.mark_generation_submitted(p_gen uuid, p_provider text, p_provider_model text, p_external text, p_meta jsonb)
returns void language sql security definer set search_path = '' as $$
  update public.generations
     set provider_id = p_provider, provider_model = p_provider_model, external_id = p_external,
         provider_meta = coalesce(p_meta, '{}'), last_polled_at = now()
   where id = p_gen and status in ('queued', 'running');
$$;

-- Progress from a webhook or a poll (never moves a finished job).
create or replace function public.update_generation_progress(p_gen uuid, p_status public.gen_status, p_progress int)
returns void language sql security definer set search_path = '' as $$
  update public.generations
     set status = p_status,
         progress = greatest(progress, least(99, greatest(0, coalesce(p_progress, progress)))),
         started_at = case when p_status = 'running' then coalesce(started_at, now()) else started_at end,
         last_polled_at = now()
   where id = p_gen and status in ('queued', 'running') and p_status in ('queued', 'running');
$$;

-- Lease the right to finish a job (copy outputs to Storage). Webhook + poll can race: only one wins;
-- a crashed worker's lease expires after 5 minutes.
create or replace function public.claim_generation_finish(p_gen uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.generations set finishing_at = now()
   where id = p_gen and status in ('queued', 'running')
     and (finishing_at is null or finishing_at < now() - interval '5 minutes');
  return found;
end $$;

-- Finish exactly once: succeeded → capture the hold, book the real cost, register the files, notify;
-- failed / canceled → automatic refund, give back the reserved budget, notify on failure.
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
    if p_status = 'failed' then
      insert into public.notifications (user_id, kind, title, body, href)
           values (g.user_id, 'generation_failed', 'generation_failed', g.cost::text, '/app/history?focus=' || g.id);
    end if;
  end if;
  return true;
end $$;

revoke all on function public.provider_cooldown(text, int, text) from public, anon, authenticated;
revoke all on function public.start_generation(uuid, text, text, text, text, jsonb, jsonb, uuid, int, numeric, text, int, int, text, boolean) from public, anon, authenticated;
revoke all on function public.mark_generation_submitted(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.update_generation_progress(uuid, public.gen_status, int) from public, anon, authenticated;
revoke all on function public.claim_generation_finish(uuid) from public, anon, authenticated;
revoke all on function public.finish_generation(uuid, public.gen_status, jsonb, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.provider_cooldown(text, int, text) to service_role;
grant execute on function public.start_generation(uuid, text, text, text, text, jsonb, jsonb, uuid, int, numeric, text, int, int, text, boolean) to service_role;
grant execute on function public.mark_generation_submitted(uuid, text, text, text, jsonb) to service_role;
grant execute on function public.update_generation_progress(uuid, public.gen_status, int) to service_role;
grant execute on function public.claim_generation_finish(uuid) to service_role;
grant execute on function public.finish_generation(uuid, public.gen_status, jsonb, text, numeric, jsonb) to service_role;

-- ------------------------------------------------------------------ catalog seed (generated: scripts/gen-model-seed.mts)
insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('flux-schnell', 'image', 'FLUX.1 schnell', 'replicate', 'black-forest-labs/flux-schnell', true, false, array['fast']::text[], 1, '{"maker":"Black Forest Labs","description":{"en":"Fast, low-cost images in a few seconds.","ar":"صور سريعة ورخيصة في ثوانٍ."},"utility":false}'::jsonb),
  ('flux-dev', 'image', 'FLUX.1 dev', 'replicate', 'black-forest-labs/flux-dev', false, false, array[]::text[], 2, '{"maker":"Black Forest Labs","description":{"en":"Higher detail, and image-to-image from a reference.","ar":"تفاصيل أعلى، وتحويل صورة إلى صورة من مرجع."},"utility":false}'::jsonb),
  ('seedream-4', 'image', 'Seedream 4', 'replicate', 'bytedance/seedream-4', false, false, array['4k']::text[], 3, '{"maker":"ByteDance","description":{"en":"Sharp images up to 4K, with references.","ar":"صور حادة حتى 4K مع صور مرجعية."},"utility":false}'::jsonb),
  ('nano-banana', 'image', 'Nano Banana', 'replicate', 'google/nano-banana', false, false, array['new']::text[], 4, '{"maker":"Google","description":{"en":"Edit images with words, keep faces consistent.","ar":"عدّل الصور بالكلام مع ثبات الوجوه."},"utility":false}'::jsonb),
  ('flux-kontext-pro', 'image', 'FLUX.1 Kontext Pro', 'replicate', 'black-forest-labs/flux-kontext-pro', false, false, array['pro']::text[], 5, '{"maker":"Black Forest Labs","description":{"en":"Precise edits to one image from a short instruction.","ar":"تعديلات دقيقة على صورة واحدة بأمر قصير."},"utility":false}'::jsonb),
  ('flux-1-1-pro', 'image', 'FLUX 1.1 Pro', 'replicate', 'black-forest-labs/flux-1.1-pro', false, false, array['pro']::text[], 6, '{"maker":"Black Forest Labs","description":{"en":"Premium photoreal quality.","ar":"جودة فوتوغرافية احترافية."},"utility":false}'::jsonb),
  ('seedance-1-lite', 'video', 'Seedance 1 Lite', 'replicate', 'bytedance/seedance-1-lite', true, false, array['fast']::text[], 10, '{"maker":"ByteDance","description":{"en":"Affordable text or image to video, 5–10 s.","ar":"فيديو من نص أو صورة بسعر مناسب، 5–10 ثوانٍ."},"utility":false}'::jsonb),
  ('hailuo-02', 'video', 'Hailuo 02', 'replicate', 'minimax/hailuo-02', false, false, array[]::text[], 11, '{"maker":"MiniMax","description":{"en":"Realistic physics and motion.","ar":"حركة وفيزياء واقعية."},"utility":false}'::jsonb),
  ('kling-2-5-turbo', 'video', 'Kling 2.5 Turbo Pro', 'replicate', 'kwaivgi/kling-v2.5-turbo-pro', false, false, array['pro']::text[], 12, '{"maker":"Kuaishou","description":{"en":"Cinematic 1080p motion and camera moves.","ar":"حركة سينمائية 1080p وحركات كاميرا."},"utility":false}'::jsonb),
  ('seedance-1-pro', 'video', 'Seedance 1 Pro', 'replicate', 'bytedance/seedance-1-pro', false, false, array['pro']::text[], 13, '{"maker":"ByteDance","description":{"en":"Premium detail up to 1080p, multi-shot.","ar":"تفاصيل احترافية حتى 1080p ومشاهد متعددة."},"utility":false}'::jsonb),
  ('veo-3-fast', 'video', 'Veo 3 Fast', 'replicate', 'google/veo-3-fast', false, false, array['sound', 'pro']::text[], 14, '{"maker":"Google","description":{"en":"Video with native sound and speech.","ar":"فيديو بصوت وكلام مدمج."},"utility":false}'::jsonb),
  ('wan-animate', 'video', 'Wan 2.2 Animate', 'replicate', 'wan-video/wan-2.2-animate-animation', false, true, array[]::text[], 15, '{"maker":"Alibaba","description":{"en":"Transfer motion from a clip onto your character.","ar":"انقل الحركة من مقطع إلى شخصيتك."},"utility":false}'::jsonb),
  ('eleven-flash-v2-5', 'audio', 'ElevenLabs Flash v2.5', 'elevenlabs', 'eleven_flash_v2_5', true, false, array['arabic', 'fast']::text[], 20, '{"maker":"ElevenLabs","description":{"en":"Fast, natural speech in Arabic and English.","ar":"كلام طبيعي وسريع بالعربي والإنجليزي."},"utility":false}'::jsonb),
  ('eleven-v3', 'audio', 'ElevenLabs v3', 'elevenlabs', 'eleven_v3', true, false, array['arabic', 'new']::text[], 21, '{"maker":"ElevenLabs","description":{"en":"The most expressive voices, emotion and tone.","ar":"أكثر الأصوات تعبيراً بالمشاعر والنبرة."},"utility":false}'::jsonb),
  ('eleven-sfx', 'audio', 'ElevenLabs Sound Effects', 'elevenlabs', 'sound-generation', true, false, array['fast']::text[], 22, '{"maker":"ElevenLabs","description":{"en":"Sound effects from a short description.","ar":"مؤثرات صوتية من وصف قصير."},"utility":false}'::jsonb),
  ('eleven-music', 'audio', 'ElevenLabs Music', 'elevenlabs', 'music_v1', false, false, array[]::text[], 23, '{"maker":"ElevenLabs","description":{"en":"Original music by genre, mood and length.","ar":"موسيقى أصلية حسب النوع والمزاج والمدة."},"utility":false}'::jsonb),
  ('real-esrgan', 'image', 'Real-ESRGAN', 'replicate', 'nightmareai/real-esrgan', false, false, array[]::text[], 90, '{"maker":"Open source","description":{"en":"Upscale images 2× or 4×.","ar":"تكبير الصور 2× أو 4×."},"utility":true}'::jsonb),
  ('bg-remover', 'image', 'Background Remover', 'replicate', '851-labs/background-remover', false, false, array[]::text[], 91, '{"maker":"Open source","description":{"en":"Remove the background from an image.","ar":"إزالة خلفية الصورة."},"utility":true}'::jsonb)
on conflict (slug) do nothing;

insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'flux-schnell', 'image', 1, 0.003, '{}'::jsonb),
  ('model', 'flux-dev', 'image', 4, 0.025, '{}'::jsonb),
  ('model', 'seedream-4', 'image', 5, 0.03, '{}'::jsonb),
  ('model', 'nano-banana', 'image', 6, 0.039, '{}'::jsonb),
  ('model', 'flux-kontext-pro', 'image', 7, 0.04, '{}'::jsonb),
  ('model', 'flux-1-1-pro', 'image', 7, 0.04, '{}'::jsonb),
  ('model', 'seedance-1-lite', 'second', 6, 0.036, '{"res":{"480p":{"perUnit":3,"providerUsdPerUnit":0.018},"720p":{"perUnit":6,"providerUsdPerUnit":0.036},"1080p":{"perUnit":11,"providerUsdPerUnit":0.072}}}'::jsonb),
  ('model', 'hailuo-02', 'second', 7, 0.045, '{"res":{"720p":{"perUnit":7,"providerUsdPerUnit":0.045},"1080p":{"perUnit":13,"providerUsdPerUnit":0.08}}}'::jsonb),
  ('model', 'kling-2-5-turbo', 'second', 11, 0.07, '{"res":{"1080p":{"perUnit":11,"providerUsdPerUnit":0.07}}}'::jsonb),
  ('model', 'seedance-1-pro', 'second', 5, 0.03, '{"res":{"480p":{"perUnit":5,"providerUsdPerUnit":0.03},"1080p":{"perUnit":23,"providerUsdPerUnit":0.15}}}'::jsonb),
  ('model', 'veo-3-fast', 'second', 23, 0.15, '{"res":{"720p":{"perUnit":23,"providerUsdPerUnit":0.15},"1080p":{"perUnit":23,"providerUsdPerUnit":0.15}}}'::jsonb),
  ('model', 'wan-animate', 'second', 8, 0.05, '{}'::jsonb),
  ('model', 'eleven-flash-v2-5', '100chars', 1, 0.004, '{}'::jsonb),
  ('model', 'eleven-v3', '100chars', 2, 0.008, '{}'::jsonb),
  ('model', 'eleven-sfx', 'clip', 3, 0.016, '{}'::jsonb),
  ('model', 'eleven-music', '10seconds', 4, 0.02, '{}'::jsonb),
  ('edit.upscale-image', null, 'image', 1, 0.003, '{}'::jsonb),
  ('edit.remove-bg', null, 'image', 1, 0.001, '{}'::jsonb),
  ('edit.upscale-video', null, 'second', 3, 0.02, '{}'::jsonb),
  ('edit.inpaint', null, 'image', 3, 0.018, '{}'::jsonb),
  ('edit.outpaint', null, 'image', 4, 0.024, '{}'::jsonb),
  ('edit.relight', null, 'image', 4, 0.024, '{}'::jsonb),
  ('edit.stabilize', null, 'second', 2, 0.01, '{}'::jsonb),
  ('edit.color', null, 'second', 2, 0.01, '{}'::jsonb),
  ('edit.reframe', null, 'second', 2, 0.012, '{}'::jsonb),
  ('edit.compress', null, 'job', 1, 0.002, '{}'::jsonb),
  ('characters.train', null, 'job', 40, 1.2, '{}'::jsonb),
  ('apps.run', null, 'job', 6, 0.04, '{}'::jsonb),
  ('audio.dub', null, 'second', 2, 0.012, '{}'::jsonb)
on conflict (tool, model_slug) do nothing;

insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('flux-schnell', 'replicate', 'black-forest-labs/flux-schnell', null, 0, false),
  ('flux-schnell', 'fal', 'fal-ai/flux/schnell', null, 1, false),
  ('flux-dev', 'replicate', 'black-forest-labs/flux-dev', null, 0, false),
  ('flux-dev', 'fal', 'fal-ai/flux/dev', 'fal-ai/flux/dev/image-to-image', 1, false),
  ('seedream-4', 'replicate', 'bytedance/seedream-4', null, 0, false),
  ('seedream-4', 'fal', 'fal-ai/bytedance/seedream/v4/text-to-image', 'fal-ai/bytedance/seedream/v4/edit', 1, false),
  ('nano-banana', 'replicate', 'google/nano-banana', null, 0, false),
  ('nano-banana', 'fal', 'fal-ai/nano-banana', 'fal-ai/nano-banana/edit', 1, false),
  ('flux-kontext-pro', 'replicate', 'black-forest-labs/flux-kontext-pro', null, 0, false),
  ('flux-kontext-pro', 'fal', 'fal-ai/flux-pro/kontext', null, 1, false),
  ('flux-1-1-pro', 'replicate', 'black-forest-labs/flux-1.1-pro', null, 0, false),
  ('flux-1-1-pro', 'fal', 'fal-ai/flux-pro/v1.1', null, 1, false),
  ('seedance-1-lite', 'replicate', 'bytedance/seedance-1-lite', null, 0, false),
  ('seedance-1-lite', 'fal', 'fal-ai/bytedance/seedance/v1/lite/text-to-video', 'fal-ai/bytedance/seedance/v1/lite/image-to-video', 1, false),
  ('hailuo-02', 'replicate', 'minimax/hailuo-02', null, 0, false),
  ('hailuo-02', 'fal', 'fal-ai/minimax/hailuo-02/standard/text-to-video', 'fal-ai/minimax/hailuo-02/standard/image-to-video', 1, false),
  ('kling-2-5-turbo', 'replicate', 'kwaivgi/kling-v2.5-turbo-pro', null, 0, false),
  ('kling-2-5-turbo', 'fal', 'fal-ai/kling-video/v2.5-turbo/pro/text-to-video', 'fal-ai/kling-video/v2.5-turbo/pro/image-to-video', 1, false),
  ('seedance-1-pro', 'replicate', 'bytedance/seedance-1-pro', null, 0, false),
  ('seedance-1-pro', 'fal', 'fal-ai/bytedance/seedance/v1/pro/text-to-video', 'fal-ai/bytedance/seedance/v1/pro/image-to-video', 1, false),
  ('veo-3-fast', 'replicate', 'google/veo-3-fast', null, 0, false),
  ('veo-3-fast', 'fal', 'fal-ai/veo3/fast', 'fal-ai/veo3/fast/image-to-video', 1, false),
  ('wan-animate', 'replicate', 'wan-video/wan-2.2-animate-animation', null, 0, false),
  ('eleven-flash-v2-5', 'elevenlabs', 'eleven_flash_v2_5', null, 0, false),
  ('eleven-v3', 'elevenlabs', 'eleven_v3', null, 0, false),
  ('eleven-sfx', 'elevenlabs', 'sound-generation', null, 0, false),
  ('eleven-music', 'elevenlabs', 'music_v1', null, 0, false),
  ('real-esrgan', 'replicate', 'nightmareai/real-esrgan', null, 0, true),
  ('bg-remover', 'replicate', '851-labs/background-remover', null, 0, true)
on conflict (model_slug, provider_id) do nothing;
