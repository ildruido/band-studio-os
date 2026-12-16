# BS-006 Spike 6: brief-to-prompt

**Status: not finished. The image part has not been run.** No image-provider key exists in the build environment, so no image was generated. The three acceptance criteria are about what a person sees in images, so none of them is met yet. What is done and ready is the prompt side: a compiler from band identity to prompt, an offline test of which inputs reach the prompt, and a runner that makes the images as soon as a key exists.

## What is ready
- `spikes/bs-006/compile.mjs`: turns an identity (genre, grit 1 to 5, vibe, colours, references as a description, "never like this" list) plus a gig scene into one art prompt. Two styles: **naive** (grit as a bare number, what the BS-001 runner does) and **translated** (each grit level becomes concrete words such as "photocopy and xerox texture, uneven ink" or "torn and taped paper, harsh flash").
- `spikes/bs-006/ablate.mjs`: builds the full test matrix offline (run it: `node spikes/bs-006/ablate.mjs`). 13 prompts: two different bands with the same gig (A), the same band at grit 1 and 5 in both styles (B), and the same band with one input removed at a time (C: never-list, references, colours, vibe, genre).
- `spikes/bs-006/run.mjs`: makes one image per prompt with OpenAI gpt-image-1, same adapter as BS-001. Not tested against the live API.

## What the offline run shows
- Every identity input lands in the prompt, and removing one changes only its own sentence, so any difference in images can be traced to that input.
- With a bare grit number the prompt for grit 1 and grit 5 differs by one digit. A model is unlikely to turn "1 out of 5" into a visible change. The translated style puts different visual words at each end. This is the main hypothesis to test with images.
- The "never like this" list goes in as "Avoid: ...". Image models often draw what a prompt names even after "avoid", and FLUX-style models have no negative prompt. Worth checking in the images; the fallback is to describe the opposite look in positive words.
- References stay descriptions, never artist names (domain rule and rights).

## Still to do to meet the acceptance criteria
1. Admin adds `OPENAI_API_KEY` (or the BS-001 chosen provider) as a session secret, never in the repo.
2. `node spikes/bs-006/ablate.mjs && node spikes/bs-006/run.mjs`. About 13 images, roughly 0.5 EUR at medium quality (desk estimate, not measured).
3. Score by eye, ideally by a bandmate who has not seen the labels:
   - A: shuffle A1 and A2 with the two band descriptions; can the person match them? (criterion 1)
   - B: is grit 1 vs 5 visibly different, in the naive and translated style? (criterion 2)
   - C: for each removed input, does the image change in the way that input promises? Mark inputs "matters" or "does nothing". (criterion 3)
4. Reuse the A and B images in the blind test (E2).

## Proposed follow-ups (not added to the backlog)
- Re-run once BS-001 names the provider, so this spike uses the chosen one.
- If the never-list is ignored, test a positive-rewrite of the list in the compiler.
