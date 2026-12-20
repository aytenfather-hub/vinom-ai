-- Marketing studio, real mode: URL → ad and the ad editor run one Seedance 1 Lite shot (server model, server price,
-- 5 or 10 s). Off until a real staging run; admins can use it before (server/gen/characters-gate.ts).
insert into public.feature_flags(key, description, enabled, rollout_pct)
values ('mstudio.live', 'Marketing studio: URL → ad + ad editor on Seedance 1 Lite (real mode)', false, 0)
on conflict (key) do nothing;
