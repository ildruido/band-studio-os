# Spike BS-005: review link on phones

Status: **partly done.** The flow is built as a small working demo and passes every check in an emulated phone browser. It has **not** been tried on a real iPhone or Android phone (none available here): that needs the Admin's phones, about 10 minutes. Kit: [bs-005-kit/](bs-005-kit/).

## What was built (throwaway)

A zero-dependency demo server. A link is a random 32-byte token; only its SHA-256 is stored. A bandmate opens the link, gives a first name once (remembered on the phone), then taps **OK** or **No** on each asset. **No** opens a small sheet with four one-tap reasons ("Not us", "Wrong info", "Too busy", "Hard to read") or a few typed words, and the reason is optional.

## Results (emulated: Chromium with iPhone 13, iPhone SE and Pixel 7 sizes and touch; run `node bs-005-kit/run-emulated.mjs`)

| Check | Result |
| --- | --- |
| Name once, then approve each asset | Pass on all three sizes. Approving an asset is **1 tap**; a veto is **2 taps** (No, then a reason chip). A whole 3-asset review incl. name takes 5 taps. |
| Speed | Page ready in 50 to 90 ms on localhost; a full 3-asset pass in about 0.4 s of machine time. Real mobile networks will add to this: not measured. |
| Tap size | Smallest main button 52 px high; the four reason chips in the veto sheet are 44 px (guideline: 44 to 48). No sideways scroll at 320 px wide. |
| Return visit | Name is not asked again; earlier answers show as done after a reload. |
| Link stored as hash only | Pass: the raw token appears nowhere in the store; decisions are keyed by the hash. |
| Expired link | Message "This link has expired. Ask the band for a new one." HTTP 410, no campaign name, no assets, no buttons. |
| Revoked link | "The band turned this link off. Ask them for a new one." Same: no data. |
| Unknown or mistyped link | "This link does not work. Check you copied all of it..." Same: no data. |
| Browser headers | `no-store`, `Referrer-Policy: no-referrer`, `noindex`, strict content security policy: a forwarded link is not cached, indexed or leaked through referrers. |
| Several bandmates on one link | Pass: each reviewer sees only their own answers (a second person on the same link starts clean). The real data model needs one decision per reviewer per asset, newest wins. |
| Link revoked while someone is reviewing | The next tap shows the "turned off" message; no false "You said OK". |
| Bad input | A malformed decision is refused (400); a body over 2 KB is refused (413); both are tested. |

## What felt slow or unclear (judged on the emulated run and the screens; confirm on phones)

1. **A veto is two taps and a sheet.** Fine for a rare veto, but the sheet covers the asset the person is judging. Candidate fix: keep the asset visible above the sheet.
2. **No undo.** A mis-tap on OK is final in the demo. A "Change" link on a decided asset is cheap and probably needed.
3. **"No" means a revision is coming** (MVP step 6), but the screen does not say so. Add one line under the buttons.
4. **First name typed on a phone keyboard is the slowest step** (about 5 seconds for a real person, a guess). It is needed to show who approved; the driver could pre-fill names later, but that adds setup.
5. **Expired versus revoked is told apart.** This helps the bandmate and leaks nothing, but it tells a stranger that a link once existed. Acceptable for the pilot; a single "does not work" message would be stricter.
6. **Not tested:** iOS Safari behaviour (autofill of the name field, the keyboard covering the veto sheet, the home-bar gap), Android Chrome, in-app browsers opened from WhatsApp or Instagram links (likely how the link will be opened).

## Design points for the build (technical)

- Same page for every token; the status is learned only from the API, so the page itself leaks nothing. Unknown, expired and revoked all answer 410 with no data.
- Lookup is by hash of the presented token, an exact match of a 256-bit value, so timing leaks nothing useful. Add rate limiting on these routes (the stack has a limiter in `server/src/ratelimit.ts`).
- These routes sit outside the stack's sign-in: a security change. Record it in the PRD when built and have the deep reviewer look at it before release (as the backlog says).
- Decision records carry the name the reviewer typed: unverified by design, and a forwarded link works for whoever holds it (accepted risk, architecture handoff section 8).
- Per D-057 an answer never blocks the driver; the veto note is optional (D-061).

## Phone test script (about 10 minutes, needs the Admin and two phones)

1. On a laptop on the same wifi: `cd docs/spikes/bs-005-kit && node server.mjs`. It prints a URL with `<machine-ip>`; replace that with the laptop's wifi address.
2. Send that link to yourself through WhatsApp and open it **from inside WhatsApp** on an iPhone, then on an Android phone.
3. Type a first name, tap Continue. Tap OK on the first two assets, No on the third and pick a reason. Note anything slow, hidden by the keyboard or hard to tap.
4. Close and reopen the link: your name should not be asked again and your answers should show.
5. Stop the server, restart it and open the **old** link: it should say the link does not work (the demo keeps links in memory).
6. Send back what felt slow or unclear. Pass means: the whole thing felt like one tap per asset and nothing was cut off.

## Not verified

No real iPhone or Android phone, no iOS Safari or WebKit engine (only Chromium emulation), no WhatsApp or Instagram in-app browser, no real network latency, no security review (the deep reviewer must look at the real build, not this demo).

## Proposed follow-ups (not added to the backlog)

- Build the real review-link routes on the web stack (token hash table, expiry, revoke, rate limit, isolation tests) with the findings above; this is the capability the first slice needs.
- Add "Change my answer" and a line explaining what a No triggers.
- Run the phone script above once the Admin has a moment, and update this report.
