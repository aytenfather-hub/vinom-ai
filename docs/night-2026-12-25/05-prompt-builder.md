# 5 · Prompt builder (who / motion / where / camera) in the image and video studios

## Research
- Higgsfield shows camera-move presets as cards, Runway Gen-4 lists camera terms in its prompt guide, and Krea and Pika suggest style chips under the box. All of them keep the prompt as plain text the creator can edit, and none hides words.

## What was built
- `components/studio/prompt-builder.tsx`: four groups. Video: Who · Motion · Where · Camera. Image: Who · Where · Light · Camera (an image has no motion, so Light takes its place).
- A tap writes the idea into the prompt (Arabic comma in an Arabic prompt) and a second tap removes exactly those words (`lib/prompt-builder.ts`, 3 tests). The creator can still type anything.
- Desktop: under the prompt box in the panel. Mobile: a «ابنِ / Build» button in the bottom prompt opens the builder above it.
- Ideas are in the creator's language (ar/en messages), 6–8 per group.
- Switch: `studio.prompt_builder` (on). Off hides it entirely (tested).
