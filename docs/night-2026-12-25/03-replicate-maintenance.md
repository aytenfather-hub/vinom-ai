# 3 · Replicate out of credit: "under maintenance" instead of failure

## Research
- Runway, Kling and Higgsfield take an unavailable model out of the picker or mark it ("temporarily unavailable", "maintenance") and point to another model. None lets a customer press Generate, wait, and get a refund.

## What was already live (f99b1ab, a079afb)
- Switch `providers.replicate_paused` (off, waits for the owner): Replicate's models show «قيد الصيانة · راجع قريباً» / "Under maintenance · back soon", take no job, cost nothing, and 3 working alternatives are offered.
- An "out of credit" answer refunds and says "under maintenance, credits refunded"; then 30 minutes of "maintenance" with no charge.

## Gap found tonight
- After those 30 minutes the models look normal again. Replicate is still at 0, so every 30 minutes one customer presses Generate, waits and gets a refund (cooldown ended 02:44 today).

## Fix (night branch, needs deploy approval)
- Flag `providers.auto_maintenance` (on): a provider that answered "out of credit" stays under maintenance for 6 hours after its last such answer. It ends on a success, on Admin → Models → Replicate → "Resume now" after a top-up (that clears the empty state), or after 6 h with one try.
- Same customer messages, same alternatives, no charge.
