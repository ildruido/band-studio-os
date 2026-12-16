# Backlog

## Roadmap
- **Now:** BS-001, BS-003, BS-005, BS-006, BS-008, BS-009, BS-010, BS-011, BS-012, BS-013, BS-014, BS-015, BS-016, BS-017, BS-018, BS-019, BS-020, BS-035, BS-038, BS-039, BS-040
- **Next:** BS-021, BS-022, BS-023, BS-024, BS-033, BS-034, BS-036, BS-037, BS-041, BS-042, BS-043, BS-044, BS-045, BS-046, BS-047, BS-048, BS-049, BS-050, BS-051, BS-052, BS-053, BS-054, BS-055, BS-056
- **Later:** BS-025, BS-026, BS-027, BS-028, BS-029, BS-030, BS-031, BS-032

## Ready now without an image key
Built and merged, now in To test: BS-009, BS-010, BS-011, BS-015, BS-016, BS-017, BS-018, BS-019, BS-020, BS-035 (BS-018, BS-016's revision part and BS-017's files wait for generation, see their Status lines).
Can start now, no image key and no Admin step: BS-008 (harness ideas), BS-033 (instance size, tell Ale the monthly cost), BS-039 (clean worker stop), BS-040 (Claude API part), BS-042 (C2PA certificate spike), BS-043 (Code of Practice study), BS-048 (identity policy fixes), BS-049 (small UI polish), BS-050 (test and docs tidy-up), BS-051 (show why AI is blocked), BS-053 (clear export failure message), BS-054 (Docker smoke check). BS-014's pick and text edit can also be built on fixture art.
Needs an Admin step first: BS-036 (phones), BS-037 (R2 bucket, then BS-047), BS-052 (Render check), BS-056 (certificate variables), BS-044, BS-045.
Blocked on an image key: BS-001, BS-006 (images part), BS-012, BS-013, BS-014 (regenerate part), BS-034, BS-041, BS-046, BS-055.

## In progress
### BS-006 Spike 6: brief-to-prompt
- Why: Check that the band's identity (grit, "never like this", references as a description) changes the output in a way a bandmate can see.
- Acceptance criteria:
  - [ ] Given two different band identities, when the same gig is generated for each, then the outputs are clearly different and a person can tell which fits which band.
  - [ ] Given the Grit slider at both ends, when the same band is generated, then the difference is visible.
  - [ ] The report says which identity inputs matter and which do nothing.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 6. Tests H-01, the core promise. Best run after spike 1 so it uses the chosen provider.
- Status: prompt compiler and offline test matrix done; images not run (needs an image API key). Report: [docs/spikes/BS-006-brief-to-prompt.md](spikes/BS-006-brief-to-prompt.md). Follow-up BS-046. Shares its output with the blind test (E2).

### BS-040 Check which providers accept an idempotency key
- Why: Without one, a hard crash can cost one duplicate AI call (about 0.04 EUR for an image, D-063).
- Acceptance criteria:
  - [ ] Given the Claude API and each image provider in BS-001, then the report says whether each accepts an idempotency key, with a link to its own docs.
- Notes: From BS-004. Claude API can be checked now; image providers with BS-001.
- Status: Claude API part done: it does not accept an idempotency key, so the `job:step` ledger stays the only guard. Report: [docs/spikes/bs-040-idempotency-key.md](spikes/bs-040-idempotency-key.md). Image providers still open until BS-001 (image key).

## To test
### BS-005 Spike 5: review link on phones
- Why: Check that opening a link, giving a first name and approving or vetoing feels like one tap on real phones.
- Acceptance criteria:
  - [ ] Given a review link stored only as a hash, when a bandmate opens it on an iPhone and an Android phone, then they give a first name once and approve or veto each asset in one tap.
  - [ ] Given an expired or revoked link, when it is opened, then the bandmate sees a clear message and no data.
  - [ ] The report lists what felt slow or unclear.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 5. Tests H-05. Result: flow built and passes in an emulated phone browser; real-phone test still owed (BS-036), report in [docs/spikes/bs-005-review-link-on-phones.md](spikes/bs-005-review-link-on-phones.md). The routes sit outside the stack's sign-in: a security change, so record it in the PRD Decisions and have the deep reviewer look at it before release.

### BS-009 Sign in and own one band
- Why: Invited bands need an account and a place for their data that no other band can see.
- Acceptance criteria:
  - [ ] Given an invite from Ale, when a driver redeems it and sets a password, then they sign in and own one band.
  - [ ] Given two bands, when one signs in, then it can never read the other's data (automated isolation test).
  - [ ] The interface strings live outside the code so Italian and English both fit (see BS-019).
- Notes: MVP capability 1. The stack's invite-only mode (`SIGN_IN_MODE=invite`, already set). Bands, gigs, assets, decisions and costs are Postgres tables of our own, not the stack's document store (architecture handoff section 3). Needs the deep reviewer before release.
- Status: built (PR 81). Invite, one band per account, isolation test, jobs table, strings outside the code. Follow-ups: BS-050.
- Spike findings: data model carries the AI flag fields on assets (`ai_generated`, `ai_source_type`, provider id, date; locked, set by the worker; D-062). Jobs live in one Postgres `jobs` table (D-063), created here with the first tables.

### BS-011 Enter a gig
- Why: The driver types the gig once and everything in the pack is built from it.
- Acceptance criteria:
  - [ ] Given the driver is signed in, when they enter venue, city, date and time, ticket link or price, support acts and a one-line message, then the gig is saved as a campaign at the pre-gig stage.
  - [ ] Given a missing required field, then the form says which one and nothing is saved.
  - [ ] The gig can be edited before the pack is generated.
- Notes: MVP capability 3. Typed fields, no venue database. Campaign has a stage (pre-gig now, post-gig later).
- Status: built (PR 82, D-064). The lock after the pack starts is tested on the server only (BS-013 must set `pack_started_at`). Follow-ups: BS-049.

### BS-010 Set up the band's identity (light Identity Studio)
- Why: The driver describes the band once so everything generated sounds like the band.
- Acceptance criteria:
  - [ ] Given a new account, when the driver enters band name, genre tags, a Grit setting and a "never like this" list, then the identity is saved and can be edited later.
  - [ ] Given up to five reference images, when the driver uploads them, then they are shrunk on the phone, stored, and a sixth is refused; a sentence at upload says "only images you have the right to use".
  - [ ] Given an identity change, then the next generation records which identity version it used.
  - [ ] Works at 360 px wide on a phone.
- Notes: MVP capability 2 (mvp.md, D-006). Reference-image rules D-044. Depends on BS-003 (storage), BS-009 (sign-in and band). Tests H-01.
- Status: built (PR 83). Images are stored in Postgres for now (BS-047); the 12-month deletion is in BS-021. Follow-ups: BS-047, BS-048, BS-049.
- Spike findings: reference images go through the file module (D-059): the app signs only up to the size limit, then checks the real size after upload and deletes anything oversize. Direct phone upload is unproven (BS-037), so build the server-upload route first.

### BS-015 Share the pack for approval by private link
- Why: Bandmates give their view without an account, and the driver stays in control of who has the link.
- Acceptance criteria:
  - [ ] Given a campaign, when the driver creates a review link, then it is long, random, stored only as a hash, valid 30 days and tied to that campaign only.
  - [ ] Given a link, when the driver revokes it, then it stops working at once.
  - [ ] The driver can see who approved or vetoed and when.
- Notes: Roadmap slice X3, MVP capability 6. Security change outside the stack's sign-in: record in PRD Decisions, deep review before release. Approvals never block (D-057): the driver can always export or publish.
- Spike findings: link design proven in BS-005: random 32-byte token, only its SHA-256 stored; unknown, expired and revoked all answer 410 with no data; no-store, no-referrer and noindex headers; rate-limit these routes; body limit 2 KB. Approvals never block (D-057).
- Status: built. Driver side (create, copy, several per gig, turn off, list of answers) and the bandmate landing page (shows the gig, or one message for a dead link). The bandmate's own name and OK/No buttons are BS-016; the `review_decisions` table already exists for it. Real-phone check owed (BS-036). Deep review done (approved). Follow-up: BS-052.

### BS-018 Log events and AI cost, with caps
- Why: The success metrics must be readable and AI spend must never run away.
- Acceptance criteria:
  - [ ] Given the main steps (campaign started, asset generated, approved, vetoed, regenerated, exported), then each writes an event with no images, audio or file contents.
  - [ ] Given any AI call, then a cost entry is written; per-band and global caps live in the database and block calls once reached, and the driver sees why.
  - [ ] Ale can read exported campaigns per month (the North Star, D-058) and AI cost per exported campaign.
  - [ ] Ale can read the supporting metrics that depend on approval: reviewer response (share of review links fully answered before export), override rate (exports done with a vetoed or unreviewed asset) and the share of assets kept without regenerating.
- Notes: Roadmap slice X5, MVP capability 8; success-metrics.md. The cap and logging must exist before the first pilot band.
- Status: built (PR 85, D-066): events table, cost ledger, caps and admin commands (`metrics`, `ai-caps`, `set-ai-cap`) work and are tested on a real database, but nothing calls them in a live flow yet, so only the metrics and caps criteria can be tried by hand, and "each main step writes an event" is only partly met (campaign exported and approved/vetoed write events; the generation steps come with BS-012 to BS-014). The driver does not see why a call is blocked yet (BS-051). Default caps are guesses (EUR 30 global, EUR 5 per band).
- Spike findings: cost entries reuse the job ledger (`job:step` key, started then done; D-063). Add a shared request pacer per provider (BS-038). Supporting metrics read approvals, which never block (D-057).

### BS-017 Export a ready-to-post folder, with approval status
- Why: The driver can always export and post by hand, and sees which assets bandmates have not approved (D-057).
- Acceptance criteria:
  - [ ] Given a campaign, when the driver exports (whatever bandmates answered, including nothing), then they download a folder with images, print PDFs, a captions file, a suggested posting schedule and a description file.
  - [ ] Given an asset that is vetoed or not yet reviewed, when the driver exports, then the export still works, the asset is marked as not approved in the description file, and the driver sees a plain warning first that they can dismiss.
  - [ ] The description file lists each asset, its format, caption, schedule and a "made with AI" flag.
- Notes: Roadmap slice X4, MVP capability 7. The export bundle is the first connector; later connectors read the same bundle (D-009, D-040, D-057). Deep review before release.
- Spike findings: the bundle is built from the same template (D-060); marking is the last step of export and nothing may re-encode afterwards (D-062). Not approved is shown, never blocking (D-057). From BS-020: call `markFile` (server/src/marking.ts) as the last step per file, build the signer once and run it in the worker, add `descriptionBlock`; release step: set `C2PA_CERT_CHAIN_PEM` and `C2PA_PRIVATE_KEY_PEM` in Render (a self-made long-lived test certificate is fine, D-068).
- Status: built (PR for BS-017). Server module `exports` (`GET /api/exports/campaigns/<id>` and `/download`), zip built in a worker thread, AI files marked last, warning page with "Export anyway", EN/IT. Approval rule: D-069. Not tried on a real phone; file download on iPhone Safari is owed (BS-036). The files themselves (assets with images, PDFs and captions) arrive with BS-013: until then a gig shows "nothing to export yet"; tests seed assets directly. Follow-ups: BS-013 must set `ai_source_type` when it makes an asset (the column has no default, so AI art can never ship unmarked by accident); the download is a plain link, so a failed export shows the browser's error, not a message (small follow-up); dark-mode contrast of the amber status text; production needs `C2PA_CERT_CHAIN_PEM` and `C2PA_PRIVATE_KEY_PEM` in Render (BS-042); files move out of the table with the files module.

### BS-016 Bandmate approves or vetoes each asset
- Why: Approval is one tap on a phone, and a veto leads to a quick fix.
- Acceptance criteria:
  - [ ] Given a review link on a phone, when a bandmate opens it, then they give a first name once and see each asset.
  - [ ] Given an asset, when they approve it, then the decision is saved with their name and time.
  - [ ] Given a veto, then a short reason is optional (D-061), the driver is told, and they can ask for one revision. The veto never blocks anything (D-057).
  - Status: the veto is saved and shown to the driver with its reason; the "ask for one revision" action moves to BS-014 (regenerate), which needs an image key, so the third criterion is only partly met. Built in PR 89 (D-061, D-069). Follow-ups: BS-049.
- Notes: MVP capability 6, H-05. Depends on the review-link item.
- Spike findings: first name asked once and remembered; OK is one tap, No is two (sheet with four reason chips); the reason is optional (D-061, supersedes the required note above). Add a "Change my answer" link and one line saying what No triggers; keep the asset visible above the veto sheet. One decision per reviewer per asset, newest wins. Real-phone check still owed (BS-036).

### BS-020 Mark generated images as made with AI
- Why: EU labelling rules apply from launch (D-046).
- Acceptance criteria:
  - [ ] Given an exported image, then it carries the machine-readable marking chosen in spike 7 and the per-asset flag.
  - [ ] The export description lists the flag.
- Notes: Spike 7 done. architecture handoff section 6.
- Spike findings: spike 7 is done (D-062): write XMP/IPTC (`DigitalSourceType`, `CreatorTool`) first, sign C2PA last, save, no re-encode after. Source types `trainedAlgorithmicMedia` (art), `compositeWithTrainedAlgorithmicMedia` (composed poster), `none` (band photo). A CI test renders a poster and checks both marks. Builds sign with a test certificate until BS-042 delivers a real one; PDF marking worked in a one-page test only. Export description line per asset: "Made with AI (art: <provider>, composed by Band Studio OS), <date>", plus the driver note about realistic people.
- Status: marking module `server/src/marking.ts` done and tested (PNG and JPEG: XMP/IPTC then C2PA; PDF: C2PA only; per-asset flag; description lines EN/IT; certificate from the environment, D-068). Wired into the export by BS-017 (`server/src/export/worker.ts` marks each AI file last; the description file carries `descriptionBlock`). Tested by unit tests only; no real asset exists until BS-013, and the certificate is a test one (BS-042, BS-056). Follow-ups: BS-054, BS-055.

### BS-035 Build the shared flyer template
- Why: One template makes the feed flyer, story, A4 and A3 match (D-060).
- Acceptance criteria:
  - [ ] Given art and gig text, then feed, 9:16 story and A4 and A3 PDFs come from one proportional layout (no pixel sizes).
  - [ ] Given a very long band name or venue, then the text wraps or shrinks and stays inside the page.
  - [ ] Given Italian accents, the euro sign and the typographic apostrophe, then they render correctly with TrueType fonts bundled with the app.
- Notes: From BS-002. Runs in a worker thread off the request path. Works on fixture art, so it does not need the image key.
- Status: built (PR 86): library in `server/src/flyer/`, no screen or route yet, so it is tested by automated tests and by looking at renders, not by the Tester. Not run on Render or in the Docker image (BS-054), not tried on real art or a print proof (BS-034). Carry-overs for BS-013: tell the driver when characters were dropped, give `ArtError` an error code across the worker, reject CMYK JPEGs, cap worker concurrency.

### BS-019 Italian and English interface and copy
- Why: Italy comes first, the UK next.
- Acceptance criteria:
  - [ ] Given the language setting, when the driver switches between Italian and English, then the interface and generated copy follow it.
  - [ ] Given Italian text with accents on a flyer, then it renders correctly with the bundled fonts.
- Notes: D-012, D-050 to D-052 (prototype v3 had the switch). All strings kept out of the code.
- Status: the switch and all current screens are built (PR 84, D-065). Not yet met: generated copy following the language (no generator until BS-012, which must send the language with the generate request) and accents on a flyer with the bundled fonts (library done in BS-035; no flyer screen yet). Switching reloads the page and clears unfinished forms (BS-049).
- Spike findings: Satori needs TrueType fonts (OpenType/CFF Inter broke the PDF route); Liberation Sans (TTF) was clean. Accents, euro sign and typographic apostrophe checked in BS-002 (D-060).

### BS-051 Show the driver why AI is blocked
- Why: When a cap stops a call the driver must see why, in their language (BS-018).
- Acceptance criteria:
  - [ ] Given a band or global cap reached, when the driver asks for anything that needs AI, then a plain message in English or Italian says which limit stopped them.
  - [ ] `GET /api/events/allowance` reports blocked when less than one call's estimate remains.
- Notes: From BS-018. Known edges to decide or record: a retry across a month boundary counts in the first month. Pairs with BS-012.
- Status: built (BS-051): the allowance reports blocked below `MIN_CALL_MICROS` (EUR 0.10, a guess that must stay at or below the smallest real call estimate), and `src/ai/allowance.ts` gives `loadAllowance` and `blockedMessage` (EN/IT). No screen calls them yet: BS-012 to BS-014 must call `loadAllowance` first and show `blockedMessage` instead of starting a job. Recorded edges: a retry across a month boundary counts in the first month; a replay of an already started job passes even when the allowance now reads blocked.

### BS-053 Clear message when an export fails
- Why: The download is a plain link, so a failure shows the browser's error page.
- Acceptance criteria:
  - [ ] Given an export that fails, then the driver sees a plain message in their language and can try again.
- Notes: From BS-017.
- Status: built (BS-053): the Download button fetches the folder itself; on failure a plain EN/IT message shows and the same button retries. Tested in a browser with a forced 500. Follow-up: the folder is held in phone memory as one blob; fine for pilot sizes, revisit if exports grow past a few hundred MB.

### BS-054 Docker smoke check
- Why: The image has not been built since the flyer fonts and the native C2PA library arrived.
- Acceptance criteria:
  - [ ] Given the production Docker image on node:22-slim, then the flyer renders with the bundled fonts and a marked PNG verifies, and the C2PA library loads lazily so startup does not fail without it.
- Notes: From BS-020 and BS-035. Not run on Render; sizing is BS-033.
- Status: done. `bash server/smoke/docker-smoke.sh` builds the image and checks both criteria; it passed on node:22-slim (Debian, Node 22). It found one real problem: the C2PA library was loaded at start-up, so a machine that cannot load it would have stopped the whole server. It now loads on first use. Not on Render; no CI job runs it yet (needs Docker and Docker Hub access).

### BS-043 Spike: AI Act Code of Practice and watermark
- Why: We have not read the Code of Practice itself; metadata alone may not be enough.
- Acceptance criteria:
  - [ ] Given the full Code of Practice and the Omnibus text, then the report says whether signed metadata is enough for a small provider or an invisible watermark is also needed.
- Notes: From BS-007. Use the `research` skill.
- Status: done, desk part (R-010, [report](research/R-010-ai-act-code-of-practice-is-signed/report.md)): verdict Reshape. Under the Code of Practice, signed metadata alone is not enough: the default is two layers (signed metadata plus an imperceptible watermark) and a free detection tool; no SME relief from the second layer, only lower fines and lighter process duties. BS-020's marking is layer one. Open for Ale: whether to plan a watermark (follow-up spike: does the chosen image provider already watermark and does it survive our export steps?) and put the metadata-only question to the lawyer (BS-044).

### BS-048 Identity policy fixes
- Why: Small gaps in the identity form left by BS-010 touch consent and versioning.
- Acceptance criteria:
  - [ ] Given the rights sentence at upload, then it also names the D-044 exclusions (fans, crowds, minors, other people's artwork).
  - [ ] Given a band rename, then the identity version changes like any other identity edit.
  - [ ] Given the identity routes, then they have a rate limit.
- Notes: From BS-010 and D-044. Technical choices are ours; record them in the PR.
- Status: built (PR 93). Rights wording names the D-044 exclusions (EN, IT); a band rename makes a new identity version once an identity exists; identity writes limited to 60 a minute per band (reads are free).

### BS-049 Small UI polish
- Why: A set of rough edges found in review, none blocking.
- Acceptance criteria:
  - [ ] Ticket link on a gig shows as a tappable link; the past-date error and long form labels read well (BS-011).
  - [ ] Switching language keeps an unfinished gig form or sign-in fields; a second tab saves the choice (BS-019).
  - [ ] A failed identity image removal shows the right message, and duplicates are counted after removal (BS-010).
  - [ ] "Change my answer" on the review page takes effect without a new answer, and the name check matches the server (BS-016).
  - [ ] Amber status text in the export screen has enough contrast in dark mode (BS-017).
- Notes: Check each at 360 px in English and Italian.

### BS-050 Test and docs tidy-up
- Why: Review nits that keep the tests honest and the API notes complete.
- Acceptance criteria:
  - [ ] The Italian e2e asserts Italian text and uses its own email per locale (BS-009); `docs/API.md` documents 413 and `not_found`.
  - [ ] The exploratory gig e2e uses the shared `signUp` helper; the one flaky sign-up seen in a reviews e2e is found or ruled out.
  - [ ] Export description strings move into the i18n files (BS-020).
- Notes: Technical only. Merged from the BS-009, BS-011, BS-017 and BS-020 follow-ups.
- Status: built. Flaky sign-up found: the test helper's emails came from the clock plus a per-process counter, so two e2e workers could pick the same email in one millisecond; now unique. The server's description words are in `server/src/i18n/`; the export file's own labels (`TXT` in `server/src/export/bundle.ts`) are still in the code (follow-up).

### BS-008 File harness ideas for files, relational data and a job queue
- Why: The web stack asks apps to request these modules before building around a gap; the gaps must be on record.
- Acceptance criteria:
  - [ ] Given the web stack's gaps (file uploads, relational data, a job queue), when the harness-idea skill is used, then one issue per gap is open on app-studio, each stating what this app needs.
  - [ ] Our own modules stay marked interim in the stack notes until the harness answers.
- Notes: docs/inception/architecture-handoff.md section 9. Uses the `harness-idea` skill only; nothing in app-studio is edited.
- Status: done. Three issues filed on app-studio with the `harness-idea` label: files [#485](https://github.com/ildruido/app-studio/issues/485), relational data [#486](https://github.com/ildruido/app-studio/issues/486), job queue [#487](https://github.com/ildruido/app-studio/issues/487). Our own modules stay marked interim in the stack notes (CLAUDE.md). No duplicate was found; nothing else in app-studio was touched. The answers arrive at the next `harness-sync`.

## Ready
### BS-001 Spike 1: image provider bake-off
- Why: Choose the image providers that can make art that feels like a band, at a cost and on ownership terms we can accept.
- Acceptance criteria:
  - [ ] Given at least three providers and the same fixed set of band briefs, when the bake-off runs, then each provider's images, cost per image and output-ownership terms are recorded in one report.
  - [ ] Given a band brief with a "never like this" list, when each provider is tried, then the report says how well it followed the list.
  - [ ] The report names a first-choice and a fallback provider, or says none is good enough, and gives a rough AI cost per campaign.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). Question and context: docs/inception/architecture-handoff.md section 8, spike 1. Spends from the AI budget of the 100 EUR a month (D-017). Feeds the blind output test (E2) and AI cost per campaign (H-06). Tests H-01.
- Status: runner and briefs ready, not run: needs an image API key from the Admin (BS-001 report: [docs/spikes/BS-001-image-provider-bakeoff.md](spikes/BS-001-image-provider-bakeoff.md)). Blocks BS-012, BS-013, BS-014, BS-034 and BS-046.

### BS-003 Spike 3: storage and signed links
- Why: Confirm file storage works from the server and from real phones before the build depends on it.
- Acceptance criteria:
  - [ ] Given the chosen object storage, when a 5 MB image is uploaded with a signed link from an iPhone and from an Android phone, then the upload works and the file can be downloaded back.
  - [ ] The size limit is enforced on the upload and the browser security policy and bucket sharing rules work.
  - [ ] The report says whether the free tier is valid for the EU option, and what it costs at pilot size.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 3. First candidate Cloudflare R2 (EU).
- Result: desk part done, live part owed (BS-037); decision D-059 (R2 EU, short signed links, our server enforces the size limit); report in [docs/spikes/bs-003-storage-and-signed-links.md](spikes/bs-003-storage-and-signed-links.md). Not blocking: the build uses the server-upload fallback.

## Backlog
### BS-012 Walking skeleton: generate and view one flyer
- Why: Prove the whole path works once on a phone: identity and gig in, a flyer with real text out, stored, with its cost.
- Acceptance criteria:
  - [ ] Given an identity and a gig, when the driver asks for a flyer, then a job runs and the page shows progress, then a flyer variant appears within 60 seconds in 9 cases out of 10.
  - [ ] The band name, date, venue and ticket link on the flyer are real text placed by code, matching what was typed.
  - [ ] The flyer is stored as a file and opens on a phone, and a cost entry is written for every AI call.
  - [ ] If the AI provider fails, the driver sees a clear message and can retry.
- Notes: Roadmap slice X1. Needs spikes 1, 2, 3 and 4 and BS-009 to BS-011. Our own adapter for text and images, behind which the provider can be swapped (D-039). Hard monthly spend cap with an alert at 80%.
- Spike findings: use the shared flyer template (BS-035, D-060) and the job rules of D-063 (lease, retry, a cost entry per AI call with a `job:step` key, 429s back off). Needs about 1 GB instance memory for rendering (BS-033). Blocked until an image key exists (BS-001).

### BS-013 Generate the full pre-gig pack
- Why: The MVP promises a pack, not a single image.
- Acceptance criteria:
  - [ ] Given a gig, when the driver asks for the pack, then they get a flyer, a set of 9:16 stories, a feed post and captions with hashtags in the band's voice.
  - [ ] Given the Italian or English choice, then the copy is in that language.
  - [ ] The whole pack is ready within 10 minutes in 9 cases out of 10.
- Notes: Roadmap slice X2, MVP capability 4. Static images only, no video (D-018). A4 and A3 print-ready PDFs.
- Spike findings: feed, story, A4 and A3 all come from one Satori template; print is Satori SVG to PDF (D-060). Ask the image provider for 2048 px or more on the long side (A3 floor about 90 ppi, aim 125; re-check on real art, BS-034). Blocked until an image key exists.
- Carry-overs from the first slices: set `pack_started_at` when the pack starts (locks the gig, BS-011); set `ai_source_type` on every asset made (no default, so AI art never ships unmarked, BS-017); extend the existing `campaign_assets` table, do not add another (BS-016); tell the driver when characters were dropped from text and give `ArtError` an error code across the worker; reject CMYK JPEGs; cap worker concurrency; call `reserveAiCall` and `settleAiCall` around every AI call and `recordEvent` at each step (BS-018); send the interface language with the generate request (BS-019); clean provider images that already carry C2PA marks (BS-055).

### BS-014 Curate the pack: pick, regenerate, edit text
- Why: The AI proposes, the driver curates.
- Acceptance criteria:
  - [ ] Given variants of an asset, when the driver picks one, then it is the one carried forward.
  - [ ] Given an asset, when the driver regenerates it, then a new job makes a new version and the old one stays viewable.
  - [ ] Given an edit to the text, then the asset is re-composed without a new AI call and shows the new text.
- Notes: MVP capability 5. Every version records the prompt, the provider, the cost, the files and who created it.
- Carry-over from BS-016: "ask for one revision" after a veto lives here; it needs regenerate, so it waits for the image key.
- Spike findings: text edits re-run the same template with no AI call (about 0.5 s per render). Regenerate is blocked until an image key exists; pick and text edit can be built first on fixture art.

### BS-033 Choose the production instance size
- Why: One pack peaks near 380 MB and 20 renders in a row near 510 MB; a 512 MB plan is too tight with the web server on it.
- Acceptance criteria:
  - [ ] Given the render and job numbers, then the instance size (1 GB or more, or render in a short-lived child process) is chosen and recorded in the PRD Decisions with its monthly cost.
- Notes: From BS-002. Technical, but the monthly cost goes against the 13 to 18 EUR budget; tell Ale the figure. Before the first pilot band. From BS-017: an export peaks near 7.5 times its size in memory until files stream (BS-047).

### BS-034 Re-check the A3 art resolution on real art, with a print proof
- Why: The floor (about 90 ppi, aim 125) was judged on synthetic art.
- Acceptance criteria:
  - [ ] Given real art from the BS-001 winner, when A3 is composed, then the lowest acceptable resolution is restated.
  - [ ] A real print proof is looked at and the result is recorded.
- Notes: From BS-002. Blocked on the image key (BS-001). Bleed, crop marks and CMYK were not tried; say whether a printer needs them.

### BS-036 Phone check of the review link
- Why: The flow passed only in an emulated browser; iOS Safari, Android Chrome and in-app browsers (WhatsApp, Instagram) are untested.
- Acceptance criteria:
  - [ ] Given the BS-005 phone script, when the Admin runs it on one iPhone and one Android phone, then the findings (slow, hidden by keyboard, hard to tap) are added to docs/spikes/bs-005-review-link-on-phones.md.
- Notes: Admin task, about 10 minutes. Not blocking: BS-015 and BS-016 are built first; fixes follow from the result. Also check on the same phones: the bandmate name and OK/No flow (BS-016), the export download on iPhone Safari (BS-017) and the language switch (BS-019).

### BS-037 Live storage check with real phones
- Why: Direct phone upload to R2 is unproven; the size-limit behaviour is unconfirmed.
- Acceptance criteria:
  - [ ] Given an R2 EU bucket, a token and the CORS rule from the kit, when a 5 MB image is uploaded from an iPhone and an Android phone, then it downloads back identical and a wrong-size upload is refused or caught by our check.
  - [ ] The EU free tier is confirmed on the real account.
- Notes: Admin task (create bucket and token, about 10 minutes), then the kit in docs/spikes/bs-003-kit/. Not blocking: the build starts with server upload (D-059).

### BS-038 Pace AI requests with a shared limiter
- Why: Backing off alone took 153 s for 10 campaigns where the provider's real capacity is about 30 s.
- Acceptance criteria:
  - [ ] Given a provider rate limit, when 10 campaigns run at once, then refused calls (429) are rare and the batch finishes near the provider's real limit.
- Notes: From BS-004. A token bucket per provider, just under its documented limit. Built with the real AI adapter (BS-012).

### BS-039 Stop the worker cleanly on deploy
- Why: Render sends a stop signal before it kills the process; a clean stop loses nothing.
- Acceptance criteria:
  - [ ] Given a deploy while a job runs, when the stop signal arrives, then the worker stops claiming and lets in-flight steps finish for a few seconds, and any job left over is retried without a second charge.
- Notes: From BS-004. Built with the job queue in BS-009 or BS-012.

### BS-041 Re-run the load test with real rendering and a real provider
- Why: BS-004 used a fake provider and queue-only memory; real rendering uses CPU and memory in the same process.
- Acceptance criteria:
  - [ ] Given 10 campaigns at once on the chosen Render instance with real composing and the real provider, then all finish and timings and peak memory are recorded.
- Notes: From BS-004. Before the first pilot band. Needs BS-001, BS-012 and BS-033.

### BS-042 Spike: C2PA production certificate
- Why: A test certificate shows as "untrusted" in checkers.
- Acceptance criteria:
  - [ ] The report gives the price and process of a certificate from a C2PA-conformant issuer, and of a hosted signing service as the alternative, with a recommendation.
- Notes: From BS-007. Admin step to buy once chosen. Not blocking: builds sign with a test certificate. Also say whether a signature timestamp service is needed (BS-020).

### BS-044 Lawyer session on the AI Act points (Admin)
- Why: BS-007 left five legal points for a lawyer, and they join the list owed before the first pilot band (D-043).
- Acceptance criteria:
  - [ ] Given the five questions in docs/spikes/bs-007-ai-content-marking.md section 3, then a lawyer's answers are recorded.
- Notes: Admin task. Not blocking the build.

### BS-045 Check marking on a real Instagram post (Admin)
- Why: Whether a marked export gets an "AI info" label on Instagram rests on weak sources.
- Acceptance criteria:
  - [ ] Given one marked export posted to a test Instagram account, then the result (label or none) is recorded.
- Notes: Admin task. From BS-007. Needs the export (BS-017, BS-020).

### BS-046 Re-run brief-to-prompt with the chosen provider
- Why: BS-006's three criteria are about what a person sees, and no image was generated.
- Acceptance criteria:
  - [ ] Given the chosen provider, then the BS-006 matrix is run and the report says which identity inputs matter and which do nothing.
  - [ ] If the never-list is ignored, a positive-wording rewrite of it is tried in the compiler.
- Notes: From BS-006. Needs the image key and BS-001's choice. Shares output with the blind test (E2).

### BS-047 Move files out of Postgres into object storage
- Why: Reference images and export files sit in Postgres for now; an export uses about 7.5 times its size in memory.
- Acceptance criteria:
  - [ ] Given the R2 bucket from BS-037, when a driver uploads a reference image or an export is built, then the file is stored in object storage and read back through a short signed link or a stream.
  - [ ] Given a 20 MB export, then peak memory stays well below today's figure and the number is recorded.
  - [ ] Existing rows are moved without loss.
- Notes: From BS-010 and BS-017. D-059. Needs BS-037. Do before the first pilot band.

### BS-052 Check the real client address behind Render
- Why: The review-link rate limit counts per address; behind Render's proxy it only works if `X-Forwarded-For` carries the real client.
- Acceptance criteria:
  - [ ] Given a deploy on Render, when two phones open a review link, then each is counted under its own address and the limit trips for one without blocking the other.
- Notes: From BS-015. Needs a Render deploy; part of the first release check.


### BS-055 Handle provider images that already carry marks
- Why: Some image providers add their own C2PA data; signing on top must not break or drop it.
- Acceptance criteria:
  - [ ] Given an image from the chosen provider that already has C2PA or XMP marks, then the export keeps a valid chain and our flag, or says plainly why not.
- Notes: From BS-020. Needs the image key and BS-001's choice.

### BS-056 Set the C2PA certificate variables in Render (Admin)
- Why: Production export fails closed without them (BS-017, BS-020).
- Acceptance criteria:
  - [ ] Given Render's environment settings, then `C2PA_CERT_CHAIN_PEM` and `C2PA_PRIVATE_KEY_PEM` are set with a self-made long-lived test certificate (D-068), and a marked export verifies.
- Notes: Admin step, before the first release to testers. Claude hands over exact clicks and the certificate command when the release is cut. Replaced by a real certificate when BS-042 delivers one.

### BS-021 Privacy and data basics before the first pilot band
- Why: The pilot cannot start without these (D-043).
- Acceptance criteria:
  - [ ] A privacy notice is shown at sign-in and on the review-link page.
  - [ ] A band's data (band, files, review links) can be exported and deleted on request.
  - [ ] Reference images and drafts are deleted after 12 months; approved exports stay until the band deletes them.
  - [ ] The data and retention list and the processor agreements (hosting, storage, AI providers) are written down.
- Notes: Also: delete reference images after 12 months (D-044), and remove a band's cost cap row when the band is deleted (BS-018 leaves it). Architecture handoff section 6. Ale is the data controller as an individual for now (D-043). Not legal advice; a lawyer check is still owed. Pilot is parked, so this waits for Ale's go.

### BS-022 Run the free pilot with 5 to 10 bands
- Why: Real bands show whether output feels like them and whether a campaign is worth paying for.
- Acceptance criteria:
  - [ ] Given invited bands, when each runs at least one real gig campaign, then activation, "feels like us", time to campaign and repeat use are readable from the events.
  - [ ] At least 3 bands say whether they would pay for a campaign.
- Notes: Roadmap slice X6, gate G2 (D-029). Parked until Ale says go; fieldwork (E1 interviews, E2 blind test, E3 price test) runs on Ale's side. Metric targets stay open.

### BS-023 Post-gig momentum, light version
- Why: The first thing after the MVP (D-028).
- Acceptance criteria:
  - [ ] Given a gig that has happened, when the driver asks, then a thank-you carousel is generated from the band's identity with no uploads.
- Notes: Roadmap L1. Waits for gate G2.

### BS-024 Payments: pay per campaign
- Why: Revenue model (D-008).
- Acceptance criteria:
  - [ ] Given a hosted checkout, when a band pays for a campaign, then it is unlocked; no card data touches our server.
- Notes: Roadmap L2. Waits for gate G2 and the price test. Provider not chosen.

### BS-025 Idea: short video from the approved poster
- Why: Template motion from the approved poster; AI clips only after a quality test.
- Acceptance criteria:
  - [ ] Given an approved poster, then a short template-motion video can be exported (idea; criteria set when planned).
- Notes: Roadmap L3, R-009, D-047 to D-049. Own images and audio only, consent for faces, AI label.

### BS-026 Idea: grow the Identity Studio
- Why: Add identity inputs that measurably change the output.
- Acceptance criteria:
  - [ ] Idea; criteria set when planned.
- Notes: Roadmap L4. Trigger: pilot output data.

### BS-027 Idea: UK launch
- Why: English-speaking bands after Italy.
- Acceptance criteria:
  - [ ] Idea; criteria set when planned.
- Notes: Roadmap L5. Trigger: gate G2 and paying Italian bands.

### BS-028 Idea: connectors for posting, scheduling and reach
- Why: Close the loop from approval to posting (D-009, D-027).
- Acceptance criteria:
  - [ ] Idea; criteria set when planned.
- Notes: Roadmap L6. Trigger: demand from the pilot. Bandsintown Boost is a candidate.

### BS-029 Idea: full Consensus Engine
- Why: Roles, branching and vetoes with micro-revisions (D-005).
- Acceptance criteria:
  - [ ] Idea; criteria set when planned.
- Notes: Roadmap L7. Trigger: more than one active member per band.

### BS-030 Idea: highlight reels from gig media
- Why: Media upload with rights controls.
- Acceptance criteria:
  - [ ] Idea; criteria set when planned.
- Notes: Roadmap L8. Blocked on a rights study of gig photos and the post-gig item (H-07).

### BS-031 Idea: native app
- Why: If phone web proves limiting (D-019).
- Acceptance criteria:
  - [ ] Idea; criteria set when planned.
- Notes: Roadmap L9.

### BS-032 Idea: booking, riders, merch and scene-level learning
- Why: Far-future modules.
- Acceptance criteria:
  - [ ] Idea; criteria set when planned.
- Notes: Roadmap L10.

## Done
### BS-002 Spike 2: flyer compose test
- Why: Show we can produce a good phone flyer, a 9:16 story and A4 and A3 print files with real Italian text on a small server.
- Acceptance criteria:
  - [x] Given art, a band name with Italian accents and gig details, when the compose test runs, then a feed flyer, a 9:16 story and A4 and A3 PDFs come out with the text as sharp, correct text.
  - [x] The report gives peak memory and seconds per render on a small instance, names the print route, and states the lowest art resolution that looks acceptable at A3.
  - [x] Rendering runs off the request path (worker thread) and a request is not blocked while it renders.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 2. Satori and resvg for images, a PDF library for print (try two).
- Result: done; report in [docs/spikes/bs-002-flyer-compose.md](spikes/bs-002-flyer-compose.md) (D-060). Not run on Render; A3 art floor needs a re-check on real art (BS-034).

### BS-004 Spike 4: job queue under load
- Why: Check that jobs in Postgres, worked by the web server, are safe on one small instance.
- Acceptance criteria:
  - [x] Given a job cut off by a restart mid-way, when the server comes back, then the job is retried and the AI call is not charged twice.
  - [x] Given 10 campaigns queued at once, when they run on a small instance, then all finish and the report gives the timings and memory.
  - [x] Given a provider that rate-limits, when a job hits it, then the job backs off and retries instead of failing.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 4. Covers how jobs are claimed without double work (lease and retry).
- Result: done against a fake provider; report in [docs/spikes/bs-004-job-queue-under-load.md](spikes/bs-004-job-queue-under-load.md) (decision D-063). Real provider and Render runs still to do with the product code.

### BS-007 Spike 7: AI-content marking
- Why: Find out whether we can mark generated images in a machine-readable way and what we must do under EU rules.
- Acceptance criteria:
  - [x] Given a composed export file, when it is saved, then it carries machine-readable "made with AI" metadata (for example C2PA or IPTC) that survives the export.
  - [x] The report says which of the AI Act labelling duties apply to us, with sources, and what a lawyer must confirm.
  - [x] The report proposes the per-asset "made with AI" flag and its place in the export description.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 6 and section 8, spike 7; D-046 (R-008). Desk study plus a small test; not legal advice.
- Result: done; report in [docs/spikes/bs-007-ai-content-marking.md](spikes/bs-007-ai-content-marking.md) (D-062). Lawyer and certificate points are BS-042 to BS-044.
