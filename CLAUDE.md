# Band Studio OS — project instructions

**Phase: Inception** (App profile Phase: discovery). No production code until Ale signs off on the exit gate. Follow the discovery module's workflow ([WORKFLOW.md](.claude/packs/discovery/WORKFLOW.md)) and its skills, reading the Discovery profile below. [docs/inception/workflow.md](docs/inception/workflow.md) keeps this app's original inception plan and 11 exit criteria as history.

- Ask Ale only product decisions, one question at a time, each with a recommended answer. Decide technical details yourself and record them in the PR description.
- English everywhere: docs, commits, PRs and chat.
- One PR per artifact. Inception-only exception to app-studio's "never commit straight to `main`": typos and decision log entries may go straight to `main` from a local session. A cloud session can push only its own branch, so it opens a PR for those too. `new-app` drops this exception when inception closes.
- Merge your own PR as soon as the task is done and CI is green. The `Harness` workflow checks harness and docs PRs. There are no code tests yet (inception), so say so when you merge.
- Keep [docs/inception/status.md](docs/inception/status.md) current: update it in the same PR whenever an artifact's status or an open PR/risk changes.
- Every piece of research follows the `research` skill and its method ([FRAMEWORK.md](.claude/packs/research/FRAMEWORK.md)), during and after inception.
- Log every product decision in [docs/inception/decision-log.md](docs/inception/decision-log.md) in the same turn. This decision log stays the home for product decisions after inception too.
- `app-studio` is the build-phase harness. Read it, but never change it from here (no edits or PRs). An idea for improving the harness, including our discovery and inception skills once they're proven, goes through the `harness-idea` skill, which opens an issue there. Pull harness updates only when asked, with `harness-sync`. Its core (version pinned in `.claude/studio/lock.json`) was installed early, only so the health check and the `Harness` workflow guard this repo during inception. The build-phase skills (`build-feature`, `release`, `test-handoff`) aren't used until inception closes. `new-app` then adds the stack packs and merges the rest of the template into this file.

## App profile

Read by the app-studio harness skills and its health check. Values marked TBD are decided during inception and filled in by `new-app` at sign-off.

| Field          | Value |
| -------------- | ----- |
| App            | Band Studio OS (working title) |
| Phase          | discovery |
| Id prefix      | `BS` (backlog items are `BS-001`, `BS-002`, …) |
| Stack          | TBD (not decided yet; chosen in the architecture handoff) |
| User           | Ale, as the active member of an emergent indie or rock band |
| Repo           | https://github.com/ildruido/band-studio-os (private) |
| Release target | TBD (not decided yet) |
| Preview target | none |
| Capabilities   | TBD (not decided yet) |
| AI plan        | TBD (not decided yet; architecture handoff) |
| AI             | off (no AI module on) |
| Access model   | TBD (not decided yet; architecture handoff) |
| Storage shape  | TBD (not decided yet; architecture handoff) |
| Decision log   | `docs/inception/decision-log.md` (stays the home for product decisions after inception) |

### Domain rules

- Authenticity first: generated material amplifies the band's own identity, never generic corporate polish.
- Human in the loop: nothing is published without a band member's approval.

### Stack notes

- **Build / QA / Release / Preview:** TBD (not decided yet).

## Discovery profile

The discovery skills are generic: they read this section for everything about this product. Keep it current as the documents evolve (`node .claude/hooks/app-setup.mjs discovery-profile set "Row=value"`). What each row means: `.claude/packs/discovery/STACK.md`.

| Field | Value |
| --- | --- |
| Product        | Band Studio OS (working title): an AI-powered control room for emergent, independent bands |
| Target users   | Low-budget, time-poor indie and rock bands, usually run by one or two active members |
| Starting idea  | `docs/inception/starting-idea.md` (a starting point, not a fixed plan) |
| Docs folder    | `docs/inception/` |
| Sign-off mode  | autonomous with record |
| Exit criteria  | default; criterion 3 is proven by docs/research/research-plan.md (this app has no hypotheses.md); add: project and app repo set up on the harness; add: Product Brief Pack in docs/brief-pack/ (D-036) |
| Principles     | Authenticity first: amplify a band's grit and subcultural identity, never sanitized corporate polish. Human in the loop: the AI proposes, the band curates; nothing is published without approval. |
| Domain risks   | Music copyright, likeness and image rights, AI generation cost (video and media), and uploading large media files. |
| Prototype look and feel | Gritty and subcultural, phone-first. Fake data uses realistic band names, venues and flyers. |

### Discovery profile notes

Facts the Discovery profile has no row for. They replace the old Inception profile (its other rows moved into the table above).

- **Market segments:** band and artist tools, AI design and content tools, social schedulers, and DIY help (friends, freelancers).
- **Key concepts:** Identity Studio (brand context, Grit slider, anti-moodboard, lore), Consensus Engine (drivers and reviewers, swipe-to-vote), Staged Campaign Wizard (gig promotion: setup, pre-gig blitz, post-gig momentum).
- **Optional skills:** `product-management:*`, `anthropic-skills:deep-research`, `frontend-design` (used when available; `frontend-design` for prototypes).
- **Documents named differently from the module's defaults:** the hypotheses live in `docs/research/research-plan.md` (no `hypotheses.md`); the old 11 exit criteria are in `docs/inception/workflow.md` (history), and the Exit criteria row above maps them onto the default list.
- **Research method:** no difference from the module's `FRAMEWORK.md` worth keeping (checked when the module replaced the app's own copy; see `docs/research/framework.md`).

## Roles

<!-- studio:begin roles (harness-owned: a sync replaces everything up to the end marker; keep app-specific roles outside it) -->
- **The App Creator (PM) and the Tester.** The App Creator is also the Tester unless someone else tests. The App Creator describes requirements and sets priority by ordering the backlog; the Tester tests releases and reports results. Neither writes code, runs commands or manages git. The few things only the Admin can do (creating a repo, adding a repository secret, a host's settings) Claude hands over as exact clicks.
- **Claude (engineer).** Owns all code, tests, versioning, releases and the harness. Turns the App Creator's words into PRD and backlog changes, builds, ships and hands over a test script.
- Ask the App Creator only when a requirement is genuinely ambiguous or a decision is product-level. Ask one question at a time, each with a recommended answer and one line on why. Everything technical is ours to decide.
<!-- studio:end roles -->

## Git workflow

<!-- studio:begin merge-rule (harness-owned: a sync replaces everything up to the end marker; keep app-specific rules outside it) -->
- **Merging a PR** (every skill that says "merge it" means this). Open it ready for review with a Conventional Commit title. **Never open a draft PR: nothing in an app marks a draft ready, so it never merges, silently.** GitHub is reached with `gh api` (REST) only. Read the PR back (`gh api repos/<owner>/<repo>/pulls/<n>`); if `draft` is `true`, mark it ready (`gh api -X POST repos/<owner>/<repo>/pulls/<n>/ccr/ready_for_review`, so it shows `draft: false`). Then squash-merge when the required checks are green (naming the commit you read), else switch on auto-merge and follow the PR. The steps are in `.claude/skills/build-feature/merge.md`.
  - **The merge gate (a hook) refuses** a merge whose checks were not read green after the last push or, for a code change, without a passing review and QA result; any merge, auto-merge or approval in an Owner-merged repo (open the PR and say it waits for the App Creator); and every change to `app-studio`, whoever approves (file a `harness-idea` issue instead). A refusal is final: fix its cause, never go around it, and never merge a blocked PR by hand.
  - **No safety checks, no merge.** If the session did not start with "Studio harness loaded" (see `.claude/skills/harness-sync/harness.md`, "Cloud sessions"), say so in your first reply and leave merging to the App Creator unless `/tmp/studio-hooks.log` shows hooks ran.
<!-- studio:end merge-rule -->

## Threads

<!-- studio:begin thread-reports (harness-owned: a sync replaces everything up to the end marker; keep app-specific rules outside it) -->
- **Point, don't repeat.** The App Creator reads and answers in threads. A thread puts everything the App Creator must act on in its own message: the result in plain English, the test steps, and any product decision or release question about its own item (one question, with a recommended answer). The coordinator then posts only "<what is needed> - open the thread", with the thread link: it does not restate the result, the test steps or PR numbers, and adds no question of its own. It summarizes only a matter that spans threads. The App Creator can ask a thread for a shorter recap.
<!-- studio:end thread-reports -->

## Writing for the App Creator

Before saying something is done, check it, and say plainly what you did not check (for example, "no code tests ran" or "not tried on a phone").
