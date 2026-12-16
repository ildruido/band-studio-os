# R-010 AI Act Code of Practice: is signed metadata enough for a small provider?: report

Protocol: `protocol.md`, pre-registered in PR #98, on `main` as commit 2825c04 since 2026-12-16, before any search. Tier: standard. Method: `.claude/packs/research/FRAMEWORK.md`. **Not legal advice**: desk research by an AI, to be confirmed in the lawyer session (BS-044).

## Verdict

**Reshape.** Signed metadata alone is not enough. The final Code of Practice, and the Commission's opinion that it is adequate, expect image output to carry at least two machine-readable layers: digitally signed metadata plus an imperceptible watermark, and the provider must also offer a free detection tool. Small providers get proportionate treatment (a lower fine cap, lighter process duties) but no exemption from the second marking layer. Export marking as built in BS-020 is layer one only. We are fairly sure of this reading of the Code (high confidence); what we cannot settle is whether a small provider that does not sign the Code could argue a lighter solution is adequate, which is a question for the lawyer.

| Id | Hypothesis | Verdict | Confidence | Key evidence | Key evidence against |
| --- | --- | --- | --- | --- | --- |
| H1 (key) | The Code expects more than metadata for images | Supported | High | E-01, E-02, E-03 | E-01 (exceptions: closed physical products, free-form text, future proven alternatives; none fits us) |
| H2 (key) | Small providers get a lighter route for marking | Mixed | Medium | E-01, E-04 | E-01 (no carve-out in Measure 1.1) |
| H3 | A composing integrator is a provider and may rely on upstream marking | Supported | Medium | E-01, E-05 | none found; E-05 is a draft |
| H4 | The Omnibus changes the date or scope of 50(2) | Supported | Medium | E-06, E-07 | none found; Omnibus text not opened |

H2 reads Mixed because the kill criterion ("no relief for the marking duty") and the support condition (SMEs named in Article 99(6) or in the Code) are both literally met: relief exists for fines and process, not for the marking layers.

## Strongest evidence against our idea

The best case that signed metadata is enough: (1) the Code is voluntary, and a provider that does not sign it only has to show its own measures are "adequate" (E-02), judged case by case by each national authority; (2) Article 50(2) itself says "as far as technically feasible" and takes costs into account (E-04); (3) Measure 1.1 lets a provider later use a single technique if it can prove equal robustness, and allows documented internal testing meanwhile (E-01); (4) the Commission says adherence is not conclusive evidence of compliance (E-02), so the Code is a safe harbour, not the only road. A small, free, invite-only pilot with metadata only would be a bet on an authority accepting that argument. We found no source saying that bet would be accepted.

## Findings

**H1.** The Code, Section 1, Measure 1.1: "Signatories will implement a multi-layered marking approach to ensure that the outputs of their generative AI systems are marked with at least two layers of machine-readable marking" (digitally signed metadata, Sub-measure 1.1.1, and imperceptible watermarking, 1.1.2). Sub-measure 1.1.2 says the watermark "is intended to serve as a robust mechanism to complement the digitally signed metadata". Single layer is allowed only for closed physical products, free-form text, or a technique proven at least as robust. The Commission's opinion repeats "a multi-layered approach of at least two layers (metadata and watermarks)" and finds Section 1 adequate. Fingerprinting or logging is optional and "not considered sufficient" alone. The kill criterion was not triggered. Signing certificates must also be time-stamped (1.1.1), which feeds the BS-020 question on a timestamp service.

**H2.** Recital (g) of the Code: "simplified ways of compliance for SMEs and SMCs, including startups, should be possible, in a proportionate manner"; Measures 2.4 (literacy) and 4.1 (compliance process) are scaled to size; providers under 1,000,000 monthly users may charge a reasonable fee for heavy detection use. Article 99(6): for SMEs including start-ups fines are capped at the lower of the percentage or amount. No such softening appears in Measure 1.1. We found no evidence of a small-provider exemption from the watermark.

**H3.** The draft Article 50 guidelines say a provider is whoever develops a system "or has them developed" and places it on the market "under their own name or trademark", and that providers "may ... rely on the marking solution implemented by an upstream model provider or third party providing the solution ... without prejudice to their responsibility". The Code says the same for marking and for detection (Measures 1.1 and 2.1.1). So a product that composes third-party model output under its own name is likely a provider, and may buy or reuse marking and detection, but stays responsible. Our own text overlay and re-encoding happen after the model, so an upstream watermark may not survive; this is unproven here.

**H4.** The Commission's Q&A says systems "placed on the market before that date" (2 August 2026) "benefit from a transitional period for compliance until 2 December 2026", and a law-firm note ties this to the Omnibus. Both dates are past today (16 December 2026), and a new product is not a system already on the market, so this gives us no extra time.

## What we could not find

- The Official Journal text of the Digital Omnibus was not opened (H4 rests on the Commission Q&A and one law-firm note).
- The Article 50 guidelines: only the consultation draft (8 May 2026) was opened; sources conflict on whether the final guidelines are formally adopted. Not found: any text saying a downstream integrator is exempt.
- No SME association position on the watermark was found, and no authority decision on a metadata-only provider. Absence is not evidence either way.
- Cost, effort and tools for an imperceptible watermark on images were not researched here (out of scope).

## Who is missing and other limits

Commission and law-firm voices dominate; no small-provider or national-authority voice (Italy's competent authority) was found. Everything here is dated June to July 2026; guidance may change (the Code is reviewed at least every two years). Desk reading of legal text by an AI.

## What would change our mind

H1 flips if the Commission or a national authority states that signed metadata is enough for a provider in our position, or if the final guidelines carve small providers out of Commitment 1. H2 would become Supported if a source shows an SME route for Measure 1.1, and Contradicted at high confidence if the lawyer confirms no fine or process relief applies to us.

## Next: primary research needed

1. Lawyer session (BS-044): are we a provider under 50(2); does a free, invite-only pilot count as placing on the market; would an authority accept metadata-only from a non-signatory; should we sign Section 1.
2. A technical spike (a follow-up for the coordinator to backlog, not added here): which imperceptible-watermark option (the image vendor's own, or a third-party service) survives our compose and export steps, what it costs, and what detection tool we would offer.
3. Re-read the final Article 50 guidelines once the Commission formally adopts them.

## Skeptic review

_To be added after the `research-skeptic` run._

## Deviations from the protocol

One, logged in the protocol: the search was done by reading the primary texts end to end and searching inside them, plus two web searches, rather than running each planned query; the planned disconfirming queries were covered by checking the Code's exceptions and the opinion's wording. Effect: fewer independent secondary sources; the conclusion rests on primary texts.

## Evidence log

| Id | Hypothesis | For / against / neutral | Source (link) | Publisher, date, geography, sample | Grade | Interest flag | Opened | Verified quote | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| E-01 | H1, H2, H3 | for (with exceptions) | [Code of Practice on Transparency of AI-Generated Content, final (PDF)](https://ec.europa.eu/newsroom/dae/redirection/document/129555) | European Commission AI Office, 10 June 2026, EU | A | no | yes | "at least two layers of machine-readable marking"; "simplified ways of compliance for SMEs and SMCs ... should be possible, in a proportionate manner" | Section 1, Measure 1.1 and recital g. Drafted by independent chairs |
| E-02 | H1, strongest-against | neutral | [Commission page on the Code](https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content) and [Q&A on signing](https://digital-strategy.ec.europa.eu/en/faqs/signing-code-practice-transparency-ai-generated-content) | European Commission, June to July 2026 | A | no | yes | "providers and deployers that decide to comply through other means will have to demonstrate that those measures are adequate" | Code is voluntary |
| E-03 | H1 | for | [Commission Opinion on the Code](https://ec.europa.eu/newsroom/dae/redirection/document/130913) (page: [library entry](https://digital-strategy.ec.europa.eu/en/library/commission-opinion-assessment-code-practice-transparency-ai-generated-content)) | European Commission, July 2026 | A | no | yes | "a multi-layered approach of at least two layers (metadata and watermarks)"; "Section 1 of the Code adequately facilitates the effective implementation" | Restates E-01; counted with it for origin, but is a separate institutional assessment. Also: "Adherence ... does not constitute conclusive evidence of compliance" (library page) |
| E-04 | H2 | for | [AI Act Article 99 (consolidated)](https://artificialintelligenceact.eu/article/99/) and [Article 50](https://artificialintelligenceact.eu/article/50/) | Text of Regulation (EU) 2024/1689 as amended, accessed 16 Dec 2026 | A | no | yes | "In the case of SMEs, including start-ups, each fine ... shall be up to the percentages or amount ..., whichever thereof is lower" | Site is a non-official host of the legal text; not checked against EUR-Lex |
| E-05 | H3 | for | [Draft Article 50 guidelines (PDF)](https://ec.europa.eu/newsroom/dae/redirection/document/128275) | European Commission, 8 May 2026, consultation draft | A (draft) | no | yes | "rely on the marking solution implemented by an upstream model providers or third party providing the solution ... without prejudice to their responsibility" | Draft; final adoption status unclear |
| E-06 | H4 | for | [Q&A on the Code](https://digital-strategy.ec.europa.eu/en/faqs/code-practice-transparency-ai-generated-content) | European Commission, 2026 | A | no | yes | "AI systems placed on the market before that date ... benefit from a transitional period for compliance until 2 December 2026" | |
| E-07 | H4 | for | [Freshfields on the final Omnibus](https://www.freshfields.com/en/our-thinking/blogs/technology-quotient/eu-ai-act-unpacked-34-the-final-digital-omnibus-on-ai-key-amendments-to-the-a-102nber) | Law firm, 2026, EU | C | yes (sells advice) | yes | "a grace period of three months has been agreed, meaning those systems must comply with the marking and detection obligations by 2 December 2026" | Supports E-06 only; never carries a claim alone |

### Excluded

| Source | Rule that excluded it |
| --- | --- |
| Law-firm and blog summaries of the Code (search results, not opened) | Grade C/D summaries never carry a claim; the Code itself was opened |
| A DLA Piper snippet showing a 2027 date for Article 50(2) | Seen in search results only, not opened, and it conflicts with the Commission Q&A |
