# R-010 AI Act Code of Practice: is signed metadata enough for a small provider?: report

Protocol: `protocol.md`, pre-registered in PR #98, on `main` as commit 2825c04 since 2026-12-16, before any search. Tier: standard. Method: `.claude/packs/research/FRAMEWORK.md`. **Not legal advice**: desk research by an AI, to be confirmed in the lawyer session (BS-044).

## Verdict

**Reshape.** Under the Code, signed metadata alone is not enough. (Reshape follows from H1 and the protocol's "if no" branch: our current plan, metadata only, is not what the Code expects. By the framework's literal rule every key hypothesis is Supported, because the key hypotheses describe findings, so this verdict is the lead's reading of the protocol's decision line.) The final Code of Practice, and the Commission's opinion that it is adequate, expect image output to carry at least two machine-readable layers: digitally signed metadata plus an imperceptible watermark, and the provider must also offer a free detection tool. Small providers get proportionate treatment (a lower fine cap, lighter process duties) but no exemption from the second marking layer. Export marking as built in BS-020 is layer one only. We are sure of what the Code says (the text is unambiguous) but, by the independence rule, rate it medium because the Commission's opinion restates the Code rather than adding a separate source; what we cannot settle is whether a small provider that does not sign the Code could argue a lighter solution is adequate, which is a question for the lawyer.

| Id | Hypothesis | Verdict | Confidence | Key evidence | Key evidence against |
| --- | --- | --- | --- | --- | --- |
| H1 (key) | The Code expects more than metadata for images | Supported | Medium (text unambiguous; one independent A source) | E-01, E-02, E-03 | E-01 (exceptions: closed physical products, free-form text, future proven alternatives; none fits us) |
| H2 (key) | Small providers get a lighter route for marking | Supported on its own terms, but uninformative (see below) | Medium | E-01, E-04 | E-01 (no carve-out in Measure 1.1), S-02 |
| H3 | A composing integrator is a provider and may rely on upstream marking | Supported | Medium | E-01, E-05 | none found; E-05 is a draft |
| H4 | The Omnibus changes the date or scope of 50(2) | Supported for the date only | Low | E-06, E-07, S-05 | none found; Omnibus text not opened |

H2 as pre-registered was built so it could not fail (Article 99(6) has named SMEs since 2024), and we do not claim otherwise. The finding that matters for the decision is separate: **no SME relief from the second marking layer in Measure 1.1 (medium confidence)**; relief exists for fines, process duties and a detection fee only.

## Strongest evidence against our idea

The best case that signed metadata is enough: (1) the Code is voluntary, and a provider that does not sign it only has to show its own measures are "adequate" (E-02), judged case by case by each national authority; (2) Article 50(2) itself says "as far as technically feasible" and takes costs into account (E-04); (3) Measure 1.1 lets a provider later use a single technique if it can prove equal robustness, and allows documented internal testing meanwhile (E-01); (4) the Commission says adherence is not conclusive evidence of compliance (E-03 library page), so the Code is a safe harbour, not the only road. Both the Opinion (para. 21) and the draft guidelines (para. 68) also say a provider may use "a technique or a combination of techniques" and may use a single layer "if an equivalent level of compliance can be demonstrated" (S-03, S-04): the law is outcome-based, the two-layer rule is the Code's default. A small, free, invite-only pilot with metadata only would be a bet on an authority accepting that argument. We found no source saying that bet would be accepted.

## Findings

**H1.** The Code, Section 1, Measure 1.1 (the text does not call itself "final"; the Commission's Opinion confirms publication on 10 June 2026): "Signatories will implement a multi-layered marking approach to ensure that the outputs of their generative AI systems are marked with at least two layers of machine-readable marking" (digitally signed metadata, Sub-measure 1.1.1, and imperceptible watermarking, 1.1.2). Sub-measure 1.1.2 says the watermark "is intended to serve as a robust mechanism to complement the digitally signed metadata". Single layer is allowed only for closed physical products, free-form text, or a technique proven at least as robust. The Commission's opinion repeats "a multi-layered approach of at least two layers (metadata and watermarks)" and finds Section 1 adequate. Fingerprinting or logging is optional and "not considered sufficient" alone. The kill criterion was not triggered. Signing certificates must also be time-stamped (1.1.1), which feeds the BS-020 question on a timestamp service.

**H2.** Recital (g) of the Code: "simplified ways of compliance for SMEs and SMCs, including startups, should be possible, in a proportionate manner"; Measures 2.4 (literacy) and 4.1 (compliance process) are scaled to size; providers under 1,000,000 monthly users may charge a reasonable fee for heavy detection use. Article 99(6): for SMEs including start-ups fines are capped at the lower of the percentage or amount. No such softening appears in Measure 1.1. We found no evidence of a small-provider exemption from the watermark.

**H3.** The draft Article 50 guidelines say a provider is whoever develops a system "or has them developed" and places it on the market "under their own name or trademark", and that providers "may ... rely on the marking solution implemented by an upstream model provider or third party providing the solution ... without prejudice to their responsibility". The Code says the same for marking and for detection (Measures 1.1 and 2.1.1). So a product that composes third-party model output under its own name is likely a provider, and may buy or reuse marking and detection, but stays responsible. Our own text overlay and re-encoding happen after the model, so an upstream watermark may not survive; this is unproven here.

**H4.** The Commission's Q&A says systems "placed on the market before that date" (2 August 2026) "benefit from a transitional period for compliance until 2 December 2026", and a law-firm note ties this to the Omnibus. Both dates are past today (16 December 2026), and a new product is not a system already on the market, so this gives us no extra time.

## What we could not find

- The Official Journal text of the Digital Omnibus was not opened (H4 rests on the Commission Q&A, the draft guidelines' mention of the Omnibus proposal and one law-firm note; it is rated Low). The "small providers" half of H4 has no evidence at all.
- The Article 50 guidelines: only the consultation draft (8 May 2026) was opened; sources conflict on whether the final guidelines are formally adopted. Not found: any text saying a downstream integrator is exempt.
- No authority decision on a metadata-only provider. The planned disconfirming-query minimum for standard tier (2 per hypothesis) was **not met** (two web searches in total); a deviation does not waive it. The skeptic's own quick searches found an SME voice (S-02: scale-ups flagged the cost of multi-layer marking, and the final Code still requires two layers), so "no SME position" would reflect searches not run. More queries could be run if the lawyer session wants a fuller record.
- Cost, effort and tools for an imperceptible watermark on images were not researched here (out of scope).

## Dates and obligations to plan around

- Detection interoperability: Code Measure 3.4 asks signatories to implement an interoperability solution for their detection mechanisms "by 2 February 2027" (S-06).
- Measure 1.2: keep existing metadata markings on input and output (relevant to H3: our compose step must not strip an upstream mark).
- The provider must also make a detection solution available free of charge (Sub-measure 2.1.1; providers under 1,000,000 monthly users may charge for heavy use).

## Who is missing and other limits

Commission and law-firm voices dominate; no small-provider or national-authority voice (Italy's competent authority) was found. Everything here is dated June to July 2026 (the Commission policy page was last updated 25 November 2026); guidance may change (the Code is reviewed at least every two years). Desk reading of legal text by an AI.

## What would change our mind

H1 flips if the Commission or a national authority states that signed metadata is enough for a provider in our position, or if the final guidelines carve small providers out of Commitment 1. H2 would become Supported if a source shows an SME route for Measure 1.1, and Contradicted at high confidence if the lawyer confirms no fine or process relief applies to us.

## Next: primary research needed

1. Lawyer session (BS-044): are we a provider under 50(2); does a free, invite-only pilot count as placing on the market; would an authority accept metadata-only from a non-signatory; should we sign Section 1.
2. A technical spike (a follow-up for the coordinator to backlog, not added here): first, does the chosen image provider already embed an imperceptible watermark (the biggest open question: if it does and it survives our compose and export steps, H3 suggests we may not need our own)? Then which imperceptible-watermark option (the image vendor's own, or a third-party service) survives our compose and export steps, what it costs, and what detection tool we would offer.
3. Re-read the final Article 50 guidelines once the Commission formally adopts them.

## Skeptic review

The `research-skeptic` agent (fresh context) reviewed it: **sound with fixes**; its blind verdicts matched ours (H1 Supported, study Reshape) except as noted. Must-fix items and how they were resolved:

1. H2 could not fail and was reinterpreted after the data: **fixed**; verdict restated as Supported on its own terms but uninformative, plus the decision-relevant finding (no relief from the second layer).
2. Study verdict reached the wrong way: **fixed**; the verdict now says Reshape follows from H1 and the protocol's decision line.
3. H1 rated High against the independence rule: **fixed**; now Medium with the reason.
4. Disconfirming-query minimum not met: **not fixed, stated plainly** in "What we could not find"; the skeptic's own searches added S-02 to S-07 below.

Should-fix items taken: H4 lowered to Low; strongest-against now includes S-03 and S-04; E-02 and E-06 dates corrected; Measure 1.2 and the 2 February 2027 deadline added. On timing: the protocol merged first and the first fetch of the Commission pages came after that (the lead's earlier knowledge came only from the BS-007 spike). Disagreement left open: the skeptic notes the "DLA Piper 2027" snippet may be the Code's 2 February 2027 deadline rather than a conflicting Article 50(2) date; we kept it excluded as unopened.

## Deviations from the protocol

One, logged in the protocol: the search was done by reading the primary texts end to end and searching inside them, plus two web searches, rather than running each planned query; the planned disconfirming queries were covered by checking the Code's exceptions and the opinion's wording. Effect: fewer independent secondary sources; the conclusion rests on primary texts.

## Evidence log

| Id | Hypothesis | For / against / neutral | Source (link) | Publisher, date, geography, sample | Grade | Interest flag | Opened | Verified quote | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| E-01 | H1, H2, H3 | for (with exceptions) | [Code of Practice on Transparency of AI-Generated Content, final (PDF)](https://ec.europa.eu/newsroom/dae/redirection/document/129555) | European Commission AI Office, 10 June 2026, EU | A | no | yes | "at least two layers of machine-readable marking"; "simplified ways of compliance for SMEs and SMCs ... should be possible, in a proportionate manner" | Section 1, Measure 1.1 and recital g. Drafted by independent chairs |
| E-02 | H1, strongest-against | neutral | [Commission page on the Code](https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content) and [Q&A on signing](https://digital-strategy.ec.europa.eu/en/faqs/signing-code-practice-transparency-ai-generated-content) | European Commission; policy page updated 25 Nov 2026, signing Q&A 29 Jul 2026 | A | no | yes | "providers and deployers that decide to comply through other means will have to demonstrate that those measures are adequate" | Code is voluntary |
| E-03 | H1 | for | [Commission Opinion on the Code](https://ec.europa.eu/newsroom/dae/redirection/document/130913) (page: [library entry](https://digital-strategy.ec.europa.eu/en/library/commission-opinion-assessment-code-practice-transparency-ai-generated-content)) | European Commission, Opinion C(2026) 4839, 8 Jul 2026 | A | no | yes | "a multi-layered approach of at least two layers (metadata and watermarks)"; "Section 1 of the Code adequately facilitates the effective implementation" | Restates E-01; counted with it for origin, but is a separate institutional assessment. Also: "Adherence ... does not constitute conclusive evidence of compliance" (library page) |
| E-04 | H2 | for | [AI Act Article 99 (consolidated)](https://artificialintelligenceact.eu/article/99/) and [Article 50](https://artificialintelligenceact.eu/article/50/) | Text of Regulation (EU) 2024/1689 as amended, accessed 16 Dec 2026 | A | no | yes | "In the case of SMEs, including start-ups, each fine ... shall be up to the percentages or amount ..., whichever thereof is lower" | Site is a non-official host of the legal text; not checked against EUR-Lex |
| E-05 | H3 | for | [Draft Article 50 guidelines (PDF)](https://ec.europa.eu/newsroom/dae/redirection/document/128275) | European Commission, 8 May 2026, consultation draft | A (draft) | no | yes | "rely on the marking solution implemented by an upstream model providers or third party providing the solution ... without prejudice to their responsibility" | Draft; final adoption status unclear |
| E-06 | H4 | for | [Q&A on the Code](https://digital-strategy.ec.europa.eu/en/faqs/code-practice-transparency-ai-generated-content) | European Commission, 10 Jun 2026 | A | no | yes | "AI systems placed on the market before that date ... benefit from a transitional period for compliance until 2 December 2026" | |
| E-07 | H4 | for | [Freshfields on the final Omnibus](https://www.freshfields.com/en/our-thinking/blogs/technology-quotient/eu-ai-act-unpacked-34-the-final-digital-omnibus-on-ai-key-amendments-to-the-a-102nber) | Law firm, 10 Jul 2026, EU | C | yes (sells advice) | yes | "a grace period of three months has been agreed, meaning those systems must comply with the marking and detection obligations by 2 December 2026" | Supports E-06 only; never carries a claim alone |

| S-01 | H1 | for | [Bundesnetzagentur, Code page](https://bundesnetzagentur.de/EN/Areas/Digitalisation/AI/04_Transparency/code_of_practice/start.html) | German authority, 2026 | C | no | yes (by skeptic) | "at least two layers of machine-readable marking" | origin is E-01 |
| S-02 | H2 | against relief | [Clifford Chance roundtable](https://www.cliffordchance.com/hubs/tech-group-hub/tech-group/tech-group-policy-unit/making-ai-transparency-work-article-50-code-of-practice.html) | Law firm, on the 2nd draft, 3 Mar 2026 | C | yes | yes (by skeptic) | SME and scale-up participants flagged the cost of multi-layer marking | final Code still requires two layers |
| S-03 | H1 against | against | E-05 para. 68 | Commission draft, May 2026 | A (draft) | no | yes | "a technique or a combination of techniques, so long as their overall technical solution ... meets the requirements" | |
| S-04 | H1 against | against | E-03 para. 21 | Commission, 8 Jul 2026 | A | no | yes | "allowing flexibility for a single layer approach if an equivalent level of compliance can be demonstrated" | |
| S-05 | H4 | for | E-05 para. 141 | Commission draft, May 2026 | A (draft) | no | yes | "The AI Omnibus proposal ... envisages a targeted grandfathering rule ... Article 50(2)" | |
| S-06 | planning | neutral | E-01 Measure 3.4 | AI Office, 10 Jun 2026 | A | no | yes | "interoperability solution for their detection mechanisms by 2 February 2027" | |
| S-07 | H1 | neutral | [DLA Piper, 16 Jul 2026](https://www.dlapiper.com/en-gb/insights/publications/2026/07/what-the-eus-new-code-of-practice-means) | Law firm | C | yes | no (unverified) | search snippet only | no weight |

### Excluded

| Source | Rule that excluded it |
| --- | --- |
| Law-firm and blog summaries of the Code (search results, not opened) | Grade C/D summaries never carry a claim; the Code itself was opened |
| A DLA Piper snippet showing a 2027 date for Article 50(2) | Seen in search results only, not opened, and it conflicts with the Commission Q&A |
