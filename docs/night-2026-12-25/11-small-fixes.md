# 11. Three small fixes

| Fix | Switch | Status |
|---|---|---|
| a) Music picker: "Audio generations" tab, with name, length and play | (done earlier: R3) | ✓ |
| b) "How was your experience with VINOM?" window at most once every 7 days (and after 5 new successful generations), never after a rating | `reviews.prompt_weekly` (on) | ✓ |
| c) Generate during a running generation: a line under the button says how many are running and the plan's limit; a press says it again instead of doing nothing | `studio.busy_note` (on) | ✓ |

## b) The cause
- The server only checked "5 new successes since last time", with no time gap.
- An active user saw the window every few minutes, even after "Later".
- Now: the new database function `testimonial_prompt_due_weekly` adds a 7-day minimum since the last showing.
- The old function is kept and used when the switch is off.

## c) The cause
- At the limit, the button was disabled and the reason sat only in a `title` tooltip.
- That tooltip does not show on a phone, so the press looked ignored.
- Now:
  - "You have 1 generation running, and your plan allows 1 at a time…" shows under the button.
  - A press shows it as a message too.
  - It goes away as soon as a generation finishes.

## Tests
- Unit: `review-prompt-weekly.test.ts` (first time; not again within 7 days; never after a rating; the switch off brings back the old rule).
- Browser:
  - AR mobile, free plan (1 at a time): the line appeared and the press showed the message; the button came back after the generation finished.
  - EN desktop, Pro plan (4 at a time): "4 running, your plan allows 4".
  - No console errors.
