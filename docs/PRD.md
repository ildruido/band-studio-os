# Product requirements

Source documents (history, not kept in step): [MVP](inception/mvp.md), [roadmap](inception/roadmap.md), [product foundation](inception/product-foundation.md), [success metrics](inception/success-metrics.md), [constraints](inception/constraints.md), [architecture handoff](inception/architecture-handoff.md). From here the [backlog](BACKLOG.md) is the only plan.

## Goal

Band Studio OS (working title) is the creative and identity layer for a band's gig campaign: it turns the band's own identity and one gig into a ready-to-post pre-gig pack (flyer, 9:16 stories, feed post, captions) that sounds like the band, not like generic AI. It is not an "AI poster generator" and not a reach or ad product (D-027). The first version exists to answer one question with real bands: does the output feel like "us", and is a campaign worth paying for?

## Users

The **driver**: the one active member of an emergent indie or rock band who runs promotion next to a day job (D-005). Bandmates only review, from a private link, with no account. Italy first, then the UK (D-012). The personas are provisional ([personas](inception/personas.md)).

## Scope

The MVP, built as thin end-to-end slices in this order (backlog ids in brackets):

1. Seven small spikes that settle the riskiest technical questions first (BS-001 to BS-007), and filing the harness gaps (BS-008).
2. Sign-in, identity, gig, one flyer end to end (BS-009 to BS-012).
3. The full pack, curation, approval by link, export that records approval status, events and cost caps, Italian and English, AI marking (BS-013 to BS-020).
4. Before any pilot band: privacy basics (BS-021). Then the free pilot of 5 to 10 bands (BS-022).

Built on the studio `web` stack, phone-first, EU hosting, invite-only sign-in. The page is a phone-first site; code places all text on the flyer, AI makes only art and words; bandmate approvals are recorded on the server but never block: the driver can always export or publish (D-057).

## Out of scope

- Post-gig momentum, payments, short video, connectors, full Consensus Engine, highlight reels, native app, booking, riders, merch: all later (BS-023 onward, see the Roadmap in the backlog).
- AI video and audio-synced teasers (D-018); uploads of gig photos or audio (rights and size risk).
- Direct posting: the driver posts by hand from the export folder (D-009).

## Success

North Star: exported campaigns per month (D-021, changed by D-058). Supporting metrics are activation, time to campaign, "feels like us", repeat use, paid conversion, reviewer response and override rate. **All targets stay open** by Ale's rule; the events in BS-018 make them readable. Guardrails: AI cost under 30% of price, total cash under 100 EUR a month until paying customers (D-017).

## Decisions

Product decisions live in the [decision log](inception/decision-log.md). Ones that shape this plan: D-005, D-006, D-009, D-018, D-028, D-029 (free pilot), D-038 to D-040 (architecture), D-043 (data controller), D-044 to D-046 (rights and AI labelling), D-055 (inception closed), D-056 (stack), D-061 (veto reason optional on the review page), D-067 (review links: one message for any dead link).

## Open points

Each has the default we proceed on:

- Gate G1: the roadmap puts the "feels like us" blind test (E2) before the first slice. Fieldwork is parked (Ale), so spikes 1 and 6 produce the first evidence; start the slices when Ale says go.
- Approvals never block (D-057, Ale): the driver can always export or publish, whatever bandmates answered. The North Star now counts exported campaigns, and approval is read through supporting metrics (D-058).
- Review links (BS-015, built) are a security change outside the stack's sign-in: a bandmate's page and `/api/reviews/open` need no account. The token is 32 random bytes, only its SHA-256 is stored, the link is valid 30 days and tied to one campaign, the token travels after the `#` and in a POST body (never in a URL the server logs), unknown, expired and revoked links answer the same 410 with no data, the route is rate-limited per address and the body capped at 2 KB. Needs a deep review before release.
- Bandmate answers (BS-016) add a second public route, `/api/reviews/decide`, with the same token checks, limit and body cap. The first name is unverified by design: whoever holds the link can answer in any name (accepted risk, architecture handoff section 8). A reason is free text kept only in the answer row, never in an event.
- Privacy notice, retention list and processor agreements are owed before the first pilot band (D-043).

## Change log

- 2026-12-16: first PRD and backlog, written from the MVP, roadmap and architecture handoff when inception closed (D-055).
