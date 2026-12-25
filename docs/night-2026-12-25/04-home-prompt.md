# 4 · Home: type an idea before signup; sign up only on "Generate"; come back to the same text

## Research
- Higgsfield, Krea, Pika, Runway and Canva let a visitor type in the main box with no account. The wall appears only on Generate, and after signup the visitor lands in the editor with the text still there. Krea and Canva keep the draft across the sign-in redirect; none asks the visitor to type it again.

## Before (live)
- The box worked, but a signed-out visitor was sent to **log in** (not sign up), and the text lived only in the `next` link: email confirmation opened in another tab, onboarding then went to /app, and the idea was lost.

## After (night branch)
- On Generate the idea is saved in this browser for 24 hours (`lib/pending-prompt.ts`) and the studio link carries `from=home`.
- The proxy sends a signed-out visitor with `from=home` to **signup**. The signup page shows «فكرتك محفوظة» / "Your idea is saved" with the text. "Log in" keeps the destination too.
- After signup → (email confirmation, any tab) → onboarding → /app, `PendingPromptRestore` opens the same studio with the same text. Elsewhere in the app a notice says "Your idea is saved · Open it". It is used once, then cleared.
- Empty box: Generate focuses the box, no redirect.
- Hard cases: private browsing (localStorage off) still works through the `next` link; a different device has no idea saved (nothing breaks); Arabic quote marks «».
