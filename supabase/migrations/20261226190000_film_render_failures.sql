-- Film join: the real reason a join failed (ffmpeg's message, the stage it stopped at), for us only.
-- film_renders.detail stays what the customer's page may show; this table is never read by the page.
-- Additive. RLS on with no policy: only the server (service role) writes and reads it, not even the film's owner.
create table if not exists public.film_render_failures (
  id bigint generated always as identity primary key,
  render_id uuid not null references public.film_renders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid,
  code text not null,
  stage text,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists film_render_failures_render_idx on public.film_render_failures (render_id);
create index if not exists film_render_failures_created_idx on public.film_render_failures (created_at desc);
alter table public.film_render_failures enable row level security;
revoke all on public.film_render_failures from anon, authenticated;
comment on table public.film_render_failures is 'Why a film join failed (internal: ffmpeg message + stage). No policies: service role only.';
