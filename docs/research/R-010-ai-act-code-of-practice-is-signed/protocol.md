# R-010 AI Act Code of Practice: is signed metadata enough for a small provider?: protocol

Pre-registered before any search. After the first search, only the **Deviations** section changes. Method: `.claude/packs/research/FRAMEWORK.md`.

**Not legal advice.** Desk research by an AI, not reviewed by a lawyer (BS-044 owes that).

- **Type:** generic desk research on a legal text (backlog item BS-043).
- **Tier:** standard. Being wrong costs either a needless watermark build or a compliance gap before the first pilot band; no money moves and nothing ships on this alone.
- **Decision this informs:** whether export marking (signed C2PA plus IPTC metadata, built in BS-020) is enough for the pilot, or whether an invisible watermark must be planned.
- **If the answer is yes we will…; if no we will…:** Yes: keep BS-020 as built and list the Code's other expectations as follow-ups. No: propose a watermark backlog item with a cost and a time estimate, and put the question to the lawyer session (BS-044).
- **Sponsor:** the App Creator. **Lead:** Claude.
- **Kill criteria approved by the App Creator:** not required at this tier.

## Declared priors

From docs/spikes/bs-007-ai-content-marking.md (desk, weak sources): Article 50(2) probably applies to us as a provider; summaries say the Code points to signed metadata plus other layers (watermark, fingerprint) and a detection service; we had not read the Code itself. Prior belief: metadata alone is probably NOT the whole expectation, but the Code likely allows proportionate measures for small providers.

## Hypotheses

| Id | Key? | Hypothesis | Null or strongest alternative | Supported if | Kill criterion (contradicted if) |
| --- | --- | --- | --- | --- | --- |
| H1 | yes | The final Code of Practice (or the Commission's text) expects providers of image generators to apply more than metadata: at least one further technique such as an imperceptible watermark or fingerprinting. | The Code accepts signed metadata alone as sufficient for image output. | The Code text, opened by us, lists a multi-layer measure for image output as a commitment. | The Code text says metadata alone satisfies the marking commitment for images. |
| H2 | yes | The Code or the Act gives small providers or SMEs a lighter or proportionate route for marking (a different expectation, a later date or a lower fine). | No relief for small providers: the same commitments apply. | An opened primary text names SMEs/small providers in the marking commitments or in Article 99(6) and the Omnibus. | Primary texts, opened, give no relief for the marking duty. |
| H3 | no | A provider that composes the final image from a third-party model's output and its own code (as we do) is treated as a provider under 50(2) and may rely on the upstream model's marking only if it keeps it. | The upstream model vendor alone carries 50(2); we are exempt. | Primary or Commission text addresses downstream providers or "integrators". | Primary text says only the original model developer is obliged. |
| H4 | no | The Digital Omnibus on AI changes the date or scope of Article 50(2) for systems already on the market or for small providers. | The Omnibus leaves 50(2) as is. | The Omnibus text, opened, states a changed date or scope. | The Omnibus text leaves 50(2) unchanged. |

## Scope

- **Population:** providers of AI systems that generate or manipulate images or text and place them on the EU market, small company size.
- **Geography:** EU, with Italy noted.
- **Time window:** documents from 2025 onward; the final Code is dated June 2026 per our earlier spike.
- **Languages:** English (Italian if found).
- **Include / exclude rules:** primary texts (EUR-Lex, Commission, the Code itself) carry claims. Law-firm and vendor summaries are grade C/D leads only, never carrying a claim alone. Exclude marketing from watermark vendors as evidence of what the law requires.

## Search plan

| Hypothesis | Source types | Neutral queries | Disconfirming queries | Looking for the missing |
| --- | --- | --- | --- | --- |
| H1 | Commission page and Code PDF, Article 50 text | "Code of Practice marking labelling AI-generated content text"; "Code of Practice commitments watermark metadata image" | "Code of Practice metadata sufficient"; "Code of Practice proportionate measures image providers"; "Code of Practice criticism watermark not required" | critics and small-provider groups (SME associations) |
| H2 | Code text, Article 99(6), Omnibus text, Commission SME guidance | "Article 99 SME fine AI Act"; "Code of Practice SMEs small providers" | "AI Act no exemption small providers Article 50"; "Omnibus SME relief Article 50" | SME and startup associations |
| H3 | Code text, Commission Q&A / guidelines on Article 50 | "Article 50(2) downstream provider fine-tuned model"; "Article 50 guidelines who is provider" | "Article 50 obligation model developer only"; "deployer vs provider Article 50 composite" | integrators, app developers |
| H4 | Omnibus proposal and agreed text | "Digital Omnibus AI Article 50(2) grace period"; "Omnibus Article 50 transitional" | "Omnibus does not change Article 50"; "Omnibus Article 50 delay rejected" | Parliament/Council amendments |

## Type-specific checks

Each claim about the Code quotes the Code's own wording (commitment number where it has one), never a summary alone. Date every source and say whether it is the final or a draft version.

## Time box

One session. Stop and report what is left.

## Deviations

- 2026-12-16: The search read the primary texts end to end and searched inside them, plus two web searches, instead of running each planned query one by one. The planned disconfirming queries were covered by checking the Code's single-layer exceptions, the Commission's opinion and Article 99(6). Effect: fewer independent secondary sources; conclusions rest on primary texts.
