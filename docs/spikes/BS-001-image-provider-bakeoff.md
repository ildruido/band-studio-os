# BS-001 Spike 1: image provider bake-off

**Status: not finished. The bake-off has not been run.** No image-provider API keys exist in the build environment, so no image was generated and no cost, quality or "never like this" result was measured. Everything below marked *Desk, unverified* comes from secondary web sources and must be re-checked on each vendor's own pages before any decision.

## What is ready
- `spikes/bs-001/briefs.json`: four fixed band briefs (garage rock, folk-rock, post-punk, dream pop), each with a grit level and a "never like this" list.
- `spikes/bs-001/run.mjs`: throwaway runner for three candidates: OpenAI (gpt-image-1), FLUX 1.1 Pro through fal.ai, Google Imagen 4 through the Gemini API. It asks for art only, with no lettering (code places all text). It skips any provider without a key. **Not tested against live APIs.**
- Run: `OPENAI_API_KEY=… FAL_KEY=… GEMINI_API_KEY=… node spikes/bs-001/run.mjs`. Images land in `spikes/bs-001/out/` (not committed).

## Desk notes (unverified)
| Provider | Rough price per image | Ownership / commercial terms | EU note |
| --- | --- | --- | --- |
| OpenAI GPT Image | about 0.04 to 0.12 USD by size and quality; token-billed | Older terms let users use outputs commercially; current terms not read | Check data residency |
| FLUX (Black Forest Labs, via fal or Replicate) | about 0.025 to 0.055 USD (Pro/Dev), 0.003 (Schnell) | Not found; paid API licence terms to read | Host chosen decides region |
| Google Imagen / Gemini image | about 0.02 to 0.07 USD; one source says Imagen 4 Fast is retired in Aug 2026 | Google does not claim ownership; no explicit grant found | Check Vertex EU region |
| Ideogram, Recraft, Stability | 0.01 to 0.10 USD | Not checked | Not checked |

Market cluster: about 0.03 to 0.04 USD per production-quality image. Working AI cost per campaign (not measured): a pack of about 8 to 12 images with 2 to 3 attempts each gives roughly 0.5 to 1.5 EUR, consistent with the 1 to 3 EUR assumed in the architecture handoff.

Sources (secondary): [pricing roundup](https://invideo.io/blog/ai-image-model-pricing/), [API cost guide](https://tech-insider.org/ai-image-generator-api-costs-2026/), [commercial-use overview](https://www.capcut.com/create/ai-image-licensing-commercial-use-creators).

## Still to do to meet the acceptance criteria
1. Admin adds keys (one per provider, as repository or session secrets, never in the repo).
2. Run the script; score each image on "feels like the band" and on the never-list (pass/fail per item) by eye.
3. Read each vendor's own terms and pricing page; fill in the table with quotes.
4. Name first choice and fallback; compute cost per campaign from the measured results.
