# 6 · Pricing: approximate videos and images per plan + «a failed generation costs nothing»

## Research
- Higgsfield, Krea and Runway turn credits into "≈ N videos / images" on their plans. Runway names the model and length it assumed. The honest version names the model it counted with.

## What was built
- Each plan card: «حتى ≈ N فيديو أو ≈ M صورة» / "Up to ≈ N videos or ≈ M images".
- The count = plan credits ÷ the price of a typical run of the **cheapest model open now**, priced by `quote()` from the live price table (the same as the charge). Models that are hidden, «soon» or paused for maintenance are left out (`lib/catalog/plan-estimate.ts`, 2 tests).
- Under the cards: «التوليد الفاشل ما يخصم شيء: الرصيد يرجع لك تلقائياً.» and a note naming the models used and saying stronger models and longer clips cost more (the full price table is lower on the page).
- Demo mode counts with the code's own price table. On live it follows the database, so the numbers move by themselves when a price or a model changes.
