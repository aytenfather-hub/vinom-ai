-- Generate button: when the plan's parallel limit is reached, say it under the button (with the plan's number) and on
-- press, instead of a silent disabled button. Off → the earlier tooltip only. Additive.
insert into public.feature_flags (key, description, enabled, rollout_pct)
values ('studio.busy_note', 'Generate button says the parallel limit (running / plan limit) instead of silently ignoring a press', true, 100)
on conflict (key) do nothing;
