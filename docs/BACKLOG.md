# Backlog

## Roadmap
- **Now:** BS-001, BS-002, BS-003, BS-004, BS-005, BS-006, BS-007, BS-008, BS-009, BS-010, BS-011, BS-012, BS-013, BS-014, BS-015, BS-016, BS-017, BS-018, BS-019, BS-020
- **Next:** BS-021, BS-022, BS-023, BS-024
- **Later:** BS-025, BS-026, BS-027, BS-028, BS-029, BS-030, BS-031, BS-032

## In progress
### BS-006 Spike 6: brief-to-prompt
- Why: Check that the band's identity (grit, "never like this", references as a description) changes the output in a way a bandmate can see.
- Acceptance criteria:
  - [ ] Given two different band identities, when the same gig is generated for each, then the outputs are clearly different and a person can tell which fits which band.
  - [ ] Given the Grit slider at both ends, when the same band is generated, then the difference is visible.
  - [ ] The report says which identity inputs matter and which do nothing.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 6. Tests H-01, the core promise. Best run after spike 1 so it uses the chosen provider. Shares its output with the blind test (E2).

## To test
### BS-002 Spike 2: flyer compose test
- Why: Show we can produce a good phone flyer, a 9:16 story and A4 and A3 print files with real Italian text on a small server.
- Acceptance criteria:
  - [ ] Given art, a band name with Italian accents and gig details, when the compose test runs, then a feed flyer, a 9:16 story and A4 and A3 PDFs come out with the text as sharp, correct text.
  - [ ] The report gives peak memory and seconds per render on a small instance, names the print route, and states the lowest art resolution that looks acceptable at A3.
  - [ ] Rendering runs off the request path (worker thread) and a request is not blocked while it renders.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 2. Satori and resvg for images, a PDF library for print (try two).

### BS-005 Spike 5: review link on phones
- Why: Check that opening a link, giving a first name and approving or vetoing feels like one tap on real phones.
- Acceptance criteria:
  - [ ] Given a review link stored only as a hash, when a bandmate opens it on an iPhone and an Android phone, then they give a first name once and approve or veto each asset in one tap.
  - [ ] Given an expired or revoked link, when it is opened, then the bandmate sees a clear message and no data.
  - [ ] The report lists what felt slow or unclear.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 5. Tests H-05. The routes sit outside the stack's sign-in: a security change, so record it in the PRD Decisions and have the deep reviewer look at it before release.

### BS-007 Spike 7: AI-content marking
- Why: Find out whether we can mark generated images in a machine-readable way and what we must do under EU rules.
- Acceptance criteria:
  - [ ] Given a composed export file, when it is saved, then it carries machine-readable "made with AI" metadata (for example C2PA or IPTC) that survives the export.
  - [ ] The report says which of the AI Act labelling duties apply to us, with sources, and what a lawyer must confirm.
  - [ ] The report proposes the per-asset "made with AI" flag and its place in the export description.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 6 and section 8, spike 7; D-046 (R-008). Desk study plus a small test; not legal advice.

## Ready
### BS-001 Spike 1: image provider bake-off
- Why: Choose the image providers that can make art that feels like a band, at a cost and on ownership terms we can accept.
- Acceptance criteria:
  - [ ] Given at least three providers and the same fixed set of band briefs, when the bake-off runs, then each provider's images, cost per image and output-ownership terms are recorded in one report.
  - [ ] Given a band brief with a "never like this" list, when each provider is tried, then the report says how well it followed the list.
  - [ ] The report names a first-choice and a fallback provider, or says none is good enough, and gives a rough AI cost per campaign.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). Question and context: docs/inception/architecture-handoff.md section 8, spike 1. Spends from the AI budget of the 100 EUR a month (D-017). Feeds the blind output test (E2) and AI cost per campaign (H-06). Tests H-01.

### BS-003 Spike 3: storage and signed links
- Why: Confirm file storage works from the server and from real phones before the build depends on it.
- Acceptance criteria:
  - [ ] Given the chosen object storage, when a 5 MB image is uploaded with a signed link from an iPhone and from an Android phone, then the upload works and the file can be downloaded back.
  - [ ] The size limit is enforced on the upload and the browser security policy and bucket sharing rules work.
  - [ ] The report says whether the free tier is valid for the EU option, and what it costs at pilot size.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 3. First candidate Cloudflare R2 (EU).

### BS-004 Spike 4: job queue under load
- Why: Check that jobs in Postgres, worked by the web server, are safe on one small instance.
- Acceptance criteria:
  - [x] Given a job cut off by a restart mid-way, when the server comes back, then the job is retried and the AI call is not charged twice.
  - [x] Given 10 campaigns queued at once, when they run on a small instance, then all finish and the report gives the timings and memory.
  - [x] Given a provider that rate-limits, when a job hits it, then the job backs off and retries instead of failing.
- Notes: Spike (throwaway code, not product code; the result is a short report in docs/spikes/). docs/inception/architecture-handoff.md section 8, spike 4. Covers how jobs are claimed without double work (lease and retry).
- Result: done against a fake provider; report in [docs/spikes/bs-004-job-queue-under-load.md](spikes/bs-004-job-queue-under-load.md) (decision D-063). Real provider and Render runs still to do with the product code.

### BS-008 File harness ideas for files, relational data and a job queue
- Why: The web stack asks apps to request these modules before building around a gap; the gaps must be on record.
- Acceptance criteria:
  - [ ] Given the web stack's gaps (file uploads, relational data, a job queue), when the harness-idea skill is used, then one issue per gap is open on app-studio, each stating what this app needs.
  - [ ] Our own modules stay marked interim in the stack notes until the harness answers.
- Notes: docs/inception/architecture-handoff.md section 9. Uses the `harness-idea` skill only; nothing in app-studio is edited.

## Backlog
### BS-009 Sign in and own one band
- Why: Invited bands need an account and a place for their data that no other band can see.
- Acceptance criteria:
  - [ ] Given an invite from Ale, when a driver redeems it and sets a password, then they sign in and own one band.
  - [ ] Given two bands, when one signs in, then it can never read the other's data (automated isolation test).
  - [ ] The interface strings live outside the code so Italian and English both fit (see BS-019).
- Notes: MVP capability 1. The stack's invite-only mode (`SIGN_IN_MODE=invite`, already set). Bands, gigs, assets, decisions and costs are Postgres tables of our own, not the stack's document store (architecture handoff section 3). Needs the deep reviewer before release.

### BS-010 Set up the band's identity (light Identity Studio)
- Why: The driver describes the band once so everything generated sounds like the band.
- Acceptance criteria:
  - [ ] Given a new account, when the driver enters band name, genre tags, a Grit setting and a "never like this" list, then the identity is saved and can be edited later.
  - [ ] Given up to five reference images, when the driver uploads them, then they are shrunk on the phone, stored, and a sixth is refused; a sentence at upload says "only images you have the right to use".
  - [ ] Given an identity change, then the next generation records which identity version it used.
  - [ ] Works at 360 px wide on a phone.
- Notes: MVP capability 2 (mvp.md, D-006). Reference-image rules D-044. Depends on BS-003 (storage), BS-009 (sign-in and band). Tests H-01.

### BS-011 Enter a gig
- Why: The driver types the gig once and everything in the pack is built from it.
- Acceptance criteria:
  - [ ] Given the driver is signed in, when they enter venue, city, date and time, ticket link or price, support acts and a one-line message, then the gig is saved as a campaign at the pre-gig stage.
  - [ ] Given a missing required field, then the form says which one and nothing is saved.
  - [ ] The gig can be edited before the pack is generated.
- Notes: MVP capability 3. Typed fields, no venue database. Campaign has a stage (pre-gig now, post-gig later).

### BS-012 Walking skeleton: generate and view one flyer
- Why: Prove the whole path works once on a phone: identity and gig in, a flyer with real text out, stored, with its cost.
- Acceptance criteria:
  - [ ] Given an identity and a gig, when the driver asks for a flyer, then a job runs and the page shows progress, then a flyer variant appears within 60 seconds in 9 cases out of 10.
  - [ ] The band name, date, venue and ticket link on the flyer are real text placed by code, matching what was typed.
  - [ ] The flyer is stored as a file and opens on a phone, and a cost entry is written for every AI call.
  - [ ] If the AI provider fails, the driver sees a clear message and can retry.
- Notes: Roadmap slice X1. Needs spikes 1, 2, 3 and 4 and BS-009 to BS-011. Our own adapter for text and images, behind which the provider can be swapped (D-039). Hard monthly spend cap with an alert at 80%.

### BS-013 Generate the full pre-gig pack
- Why: The MVP promises a pack, not a single image.
- Acceptance criteria:
  - [ ] Given a gig, when the driver asks for the pack, then they get a flyer, a set of 9:16 stories, a feed post and captions with hashtags in the band's voice.
  - [ ] Given the Italian or English choice, then the copy is in that language.
  - [ ] The whole pack is ready within 10 minutes in 9 cases out of 10.
- Notes: Roadmap slice X2, MVP capability 4. Static images only, no video (D-018). A4 and A3 print-ready PDFs.

### BS-014 Curate the pack: pick, regenerate, edit text
- Why: The AI proposes, the driver curates.
- Acceptance criteria:
  - [ ] Given variants of an asset, when the driver picks one, then it is the one carried forward.
  - [ ] Given an asset, when the driver regenerates it, then a new job makes a new version and the old one stays viewable.
  - [ ] Given an edit to the text, then the asset is re-composed without a new AI call and shows the new text.
- Notes: MVP capability 5. Every version records the prompt, the provider, the cost, the files and who created it.

### BS-015 Share the pack for approval by private link
- Why: Bandmates give their view without an account, and the driver stays in control of who has the link.
- Acceptance criteria:
  - [ ] Given a campaign, when the driver creates a review link, then it is long, random, stored only as a hash, valid 30 days and tied to that campaign only.
  - [ ] Given a link, when the driver revokes it, then it stops working at once.
  - [ ] The driver can see who approved or vetoed and when.
- Notes: Roadmap slice X3, MVP capability 6. Security change outside the stack's sign-in: record in PRD Decisions, deep review before release. Approvals never block (D-057): the driver can always export or publish.

### BS-016 Bandmate approves or vetoes each asset
- Why: Approval is one tap on a phone, and a veto leads to a quick fix.
- Acceptance criteria:
  - [ ] Given a review link on a phone, when a bandmate opens it, then they give a first name once and see each asset.
  - [ ] Given an asset, when they approve it, then the decision is saved with their name and time.
  - [ ] Given a veto, then a short note is required, the driver is told, and they can ask for one revision. The veto never blocks anything (D-057).
- Notes: MVP capability 6, H-05. Depends on the review-link item.

### BS-017 Export a ready-to-post folder, with approval status
- Why: The driver can always export and post by hand, and sees which assets bandmates have not approved (D-057).
- Acceptance criteria:
  - [ ] Given a campaign, when the driver exports (whatever bandmates answered, including nothing), then they download a folder with images, print PDFs, a captions file, a suggested posting schedule and a description file.
  - [ ] Given an asset that is vetoed or not yet reviewed, when the driver exports, then the export still works, the asset is marked as not approved in the description file, and the driver sees a plain warning first that they can dismiss.
  - [ ] The description file lists each asset, its format, caption, schedule and a "made with AI" flag.
- Notes: Roadmap slice X4, MVP capability 7. The export bundle is the first connector; later connectors read the same bundle (D-009, D-040, D-057). Deep review before release.

### BS-018 Log events and AI cost, with caps
- Why: The success metrics must be readable and AI spend must never run away.
- Acceptance criteria:
  - [ ] Given the main steps (campaign started, asset generated, approved, vetoed, regenerated, exported), then each writes an event with no images, audio or file contents.
  - [ ] Given any AI call, then a cost entry is written; per-band and global caps live in the database and block calls once reached, and the driver sees why.
  - [ ] Ale can read exported campaigns per month (the North Star, D-058) and AI cost per exported campaign.
  - [ ] Ale can read the supporting metrics that depend on approval: reviewer response (share of review links fully answered before export), override rate (exports done with a vetoed or unreviewed asset) and the share of assets kept without regenerating.
- Notes: Roadmap slice X5, MVP capability 8; success-metrics.md. The cap and logging must exist before the first pilot band.

### BS-019 Italian and English interface and copy
- Why: Italy comes first, the UK next.
- Acceptance criteria:
  - [ ] Given the language setting, when the driver switches between Italian and English, then the interface and generated copy follow it.
  - [ ] Given Italian text with accents on a flyer, then it renders correctly with the bundled fonts.
- Notes: D-012, D-050 to D-052 (prototype v3 had the switch). All strings kept out of the code.

### BS-020 Mark generated images as made with AI
- Why: EU labelling rules apply from launch (D-046).
- Acceptance criteria:
  - [ ] Given an exported image, then it carries the machine-readable marking chosen in spike 7 and the per-asset flag.
  - [ ] The export description lists the flag.
- Notes: Depends on spike 7. architecture handoff section 6.

### BS-021 Privacy and data basics before the first pilot band
- Why: The pilot cannot start without these (D-043).
- Acceptance criteria:
  - [ ] A privacy notice is shown at sign-in and on the review-link page.
  - [ ] A band's data (band, files, review links) can be exported and deleted on request.
  - [ ] Reference images and drafts are deleted after 12 months; approved exports stay until the band deletes them.
  - [ ] The data and retention list and the processor agreements (hosting, storage, AI providers) are written down.
- Notes: Architecture handoff section 6. Ale is the data controller as an individual for now (D-043). Not legal advice; a lawyer check is still owed. Pilot is parked, so this waits for Ale's go.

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
