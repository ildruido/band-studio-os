# Spike BS-007: AI-content marking

Decision: [D-062](../inception/decision-log.md). Question (architecture handoff, section 8, spike 7; D-046): can the export step embed machine-readable "made with AI" marking that survives export, and which EU AI Act duties apply to us? Desk study plus a small test. **Not legal advice**; a lawyer must confirm the points in section 3.

**Answer: yes for the file, with one hard rule: marking is the very last step of export.** Any re-encode (resize, convert, a platform upload) strips or breaks it. Embedding costs about 45 ms and 25 KB per image. Test kit: [bs-007-kit/](bs-007-kit/). Not tested here: real Instagram or WhatsApp uploads, and a production signing certificate.

## 1. Test results (Python `c2pa-python` 0.39, Pillow, sharp 0.34, ImageMagick; test-only certificate)

Two marks were tried: **IPTC/XMP** (`DigitalSourceType = trainedAlgorithmicMedia`, a plain text field) and **C2PA Content Credentials** (a signed manifest saying "created by generative AI").

| What happens to the file | IPTC/XMP mark | C2PA mark |
| --- | --- | --- |
| Written into PNG, JPEG | works | works, signature valid |
| Written into PDF (A4/A3 print) | not tested (Pillow cannot write PDF XMP) | works, signature valid |
| Both together: XMP first, C2PA signed last | works | works; file valid |
| Copied, zipped and unzipped | survives | survives, still valid |
| One byte changed after signing | n/a | detected: "Invalid" |
| Re-encoded with sharp (default) | **lost** | **lost** |
| Re-encoded with sharp keeping metadata | survives | lost (pixels changed, so the signature cannot hold) |
| Resized (sharp or ImageMagick) | lost | lost or invalid |
| Converted to WebP | lost | lost |
| ImageMagick `-strip` | lost | lost |

Findings:
1. The C2PA tool does not write the IPTC field itself: write XMP first, sign C2PA last, so one file carries both.
2. The C2PA mark is tamper-evident but not robust: any later edit breaks it. That is by design.
3. With a self-made certificate the reader reports "signing credential untrusted": expected. A real mark needs a certificate from a C2PA-trusted issuer (Admin step, cost not yet known; see section 5).
4. Signing adds about 27 KB (the certificate chain) and about 45 ms per image: negligible next to rendering (BS-002).
5. PDF signing worked in a one-page test; not checked in Acrobat or a print shop's software.

## 2. What survives posting (desk only, weak sources)
Vendor blog posts (no Meta documentation found) say Instagram reads C2PA and IPTC `DigitalSourceType` on upload to show an "AI info" label, and re-encodes the file so the marks do not come back out. So the marks protect us at export and let platforms label the post, but they will not travel with the post. This is consistent with the Act, which asks us to mark the output, not to guarantee it survives everyone's later edits. **Unverified: check on a real post** (Admin: post one marked export to a test Instagram account and see whether a label appears).

## 3. Which AI Act duties apply to us (Regulation (EU) 2024/1689, Article 50)
Sources: [Article 50 text](https://artificialintelligenceact.eu/article/50/); [Commission note on the Code of Practice, 10 June 2026](https://digital-strategy.ec.europa.eu/en/news/commission-publishes-code-practice-marking-and-labelling-ai-generated-content); secondary: [opencorpo on the 2 December 2026 date](https://www.opencorpo.com/blog/article-50-marking-2-december-2026), [Omnibus summary](https://www.dlapiper.com/en/insights/publications/law-in-tech/2026/digital-omnibus-on-ai). Only the Article text and the Commission note are primary; the Code's full text and the Omnibus regulation (2026/1744) were not read.

| Duty | Who | Applies to us? |
| --- | --- | --- |
| **50(2)** Outputs of a system that generates images (or text) must be marked in a machine-readable format and be detectable as AI-made; solutions effective, interoperable, robust and reliable "as far as technically feasible" | **Providers** of the generating system | **Probably yes.** We put a generator in front of the customer under our own name, even though the model is a third party's. Sources call this a grey zone; a lawyer must confirm. Applies from 2 August 2026. The 2 December 2026 grace only covers systems already on the market before 2 August 2026, so a new product has no grace (D-046). |
| **50(4)** Deployers must disclose deepfakes (realistic images of real people or events) as AI-made; lighter duty for evidently artistic works; AI text on matters of public interest needs a label unless a human takes editorial responsibility | **Deployers** (the band, which publishes) | **The band, not us.** Our product rule (no realistic people beyond consenting members, D-046) keeps most posters out of "deepfake". We still show the label and put the AI line in the caption. |
| **50(1)** Tell people they are talking to an AI | Providers of chatbots | **No**: no chat interface in V1. |
| **50(5)** Clear, accessible information at first exposure | Both | Yes for any visible label: plain words, visible, in the export description. |

Also relevant: the Commission's Code of Practice is voluntary but is the way to show compliance; summaries say it points to signed metadata (C2PA, IPTC) plus other layers (watermark, fingerprint) and a detection service. We have **not read the Code itself**, so whether metadata alone is "enough" for a small provider is open. Small firms get the lower fine cap (Article 99(6), per a secondary source).

**For a lawyer to confirm** (one short session):
1. Are we a *provider* under 50(2) when the model is a third party's and we compose the final poster?
2. Is signed metadata (C2PA plus IPTC) enough, or does the Code expect an invisible watermark too? Does the image vendor's own mark count for the raw art?
3. Does a poster with live AI art plus our own code-placed text still count as "synthetic image output"?
4. Italy's national AI law: any extra duty or fine for small providers?
5. Are the band's duties under 50(4) described correctly in our wording?

## 4. Proposal: the per-asset flag and the export description
**Flag.** Every asset record carries `ai_generated` (yes/no, default yes for anything touched by an image or text model), `ai_source_type` (`trainedAlgorithmicMedia` for generated art, `compositeWithTrainedAlgorithmicMedia` for our composed poster that contains it, `none` for a band-uploaded photo with no AI), the model/provider id and the date. It is set by the worker when the asset is made, cannot be edited by the user, and is copied into the export record.

**In the file.** The export step does, in this order: compose → write XMP/IPTC (`DigitalSourceType`, `CreatorTool = Band Studio OS`) → sign C2PA (action `c2pa.created`, same source type) → save. Nothing may re-encode afterwards. A test in CI renders one poster and checks both marks (the kit's check script is the model).

**In the export description (the text file or caption block in the bundle).** One line per asset: *"Made with AI (art: <provider>, composed by Band Studio OS), 16 Dec 2026"*, plus the locked caption line already planned (D-046/D-049) and a short line for the driver: *"If this shows a realistic person or event, say so when you post."* In the app the pack, the bandmate view and the Ready page keep the visible "made with AI" tag (D-049).

**Band-uploaded photos** with no AI step carry no mark. If a band photo is used as a reference image for generation, the output is marked as AI.

## 5. What we need from the Admin (not blocking)
- A production signing certificate for C2PA from a [C2PA-conformant issuer](https://c2pa.org/conformance/) (price and process not yet checked; list in follow-ups). Until then, builds can sign with a self-made test certificate, which gives the same file structure but shows as "untrusted" in checkers.
- One real post of a marked export to a test Instagram account, to see if a label appears (section 2).
- One lawyer session (section 3), joining the D-043 list of things owed before the first pilot band.

## 6. Proposed follow-ups (not added to the backlog)
1. Build item: export step writes XMP/IPTC and C2PA last, with a CI check (after BS-002's compose is productised).
2. Spike: price and process for a C2PA production certificate; try a hosted signing service as the alternative.
3. Spike: read the Code of Practice in full and decide whether a watermark layer is needed.
4. Add `ai_generated` and `ai_source_type` to the asset table in the data-model item.

## What was not verified
Real-platform behaviour; production certificate; PDF XMP; Acrobat/print-shop handling of the signed PDF; the Code of Practice and Omnibus texts (secondary sources only); any legal point.
