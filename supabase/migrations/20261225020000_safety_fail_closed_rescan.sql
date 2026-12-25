-- Safety check: fail closed + re-check of the files that missed it (22–25 Dec 2026 video outage).
-- Additive only: two switches and one service-only queue table.

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('safety.fail_closed', 'Image safety check: when it cannot run, refuse the upload (no charge) and do not deliver the result (refund) instead of letting it through', true, 100),
  ('safety.rescan', 'Re-check files that went out without a safety check (queue public.safety_rescans), a few per sweep', true, 100)
on conflict (key) do nothing;

create table if not exists public.safety_rescans (
  id bigserial primary key,
  point text not null check (point in ('upload', 'result', 'avatar')),
  ref uuid not null,
  user_id uuid not null,
  kind text not null check (kind in ('image', 'video')),
  bucket text not null,
  path text not null,
  status text not null default 'queued' check (status in ('queued', 'clean', 'blocked', 'failed')),
  category text,
  tries int not null default 0,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (point, ref, path)
);
alter table public.safety_rescans enable row level security; -- no policies: service role only
create index if not exists safety_rescans_queued on public.safety_rescans (id) where status = 'queued';

-- every video result and video upload since the check started (22 Dec): none of them could be checked
insert into public.safety_rescans (point, ref, user_id, kind, bucket, path)
select 'result', g.id, g.user_id, 'video', 'generations', o->>'path'
from public.generations g, jsonb_array_elements(g.outputs) o
where g.status = 'succeeded' and g.deleted_at is null and g.finished_at >= '2026-12-22' and o->>'kind' = 'video' and o->>'path' is not null
on conflict do nothing;

insert into public.safety_rescans (point, ref, user_id, kind, bucket, path)
select 'upload', a.id, a.user_id, 'video', 'uploads', a.storage_path
from public.assets a
where a.source = 'upload' and a.kind = 'video' and a.trashed_at is null and a.created_at >= '2026-12-22' and a.storage_path is not null
on conflict do nothing;
