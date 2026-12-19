-- Video editor v1: automatic subtitles (ElevenLabs Scribe). Closed until a real test passes.
-- The cues of one subtitles generation; written by the server (service role) only, read by the owner.
create table if not exists public.subtitle_tracks (
  generation_id   uuid primary key references public.generations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  source_asset_id uuid references public.assets(id) on delete set null,
  language        text not null default 'ar' check (language in ('ar', 'en', 'auto')),
  cues            jsonb not null default '[]'::jsonb check (jsonb_typeof(cues) = 'array'),
  created_at      timestamptz not null default now()
);
create index if not exists subtitle_tracks_user_idx on public.subtitle_tracks (user_id, created_at desc);
alter table public.subtitle_tracks enable row level security;
drop policy if exists subtitle_tracks_read_own on public.subtitle_tracks;
create policy subtitle_tracks_read_own on public.subtitle_tracks for select using (user_id = (select auth.uid()));

insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values
  ('eleven-scribe', 'audio', 'ElevenLabs Scribe', 'elevenlabs', 'scribe_v2', false, false, array[]::text[], 92, '{"maker":"ElevenLabs","description":{"en":"Speech to text with word timings, for subtitles.","ar":"تحويل الكلام لنص بتوقيت كل كلمة، للترجمة على الفيديو."},"utility":true}'::jsonb)
on conflict (slug) do nothing;

insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values
  ('model', 'eleven-scribe', 'minute', 1, 0.0037, '{}'::jsonb)
on conflict (tool, model_slug) do nothing;

insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values
  ('eleven-scribe', 'elevenlabs', 'scribe_v2', null, 0, false)
on conflict do nothing;
