# Band Studio OS — project instructions

**Phase: Build** (App profile Phase: build). Inception closed on 2026-12-16 (D-055); its documents in [docs/inception/](docs/inception/) are history, except the [decision log](docs/inception/decision-log.md), which stays the home for product decisions. The plan is [docs/BACKLOG.md](docs/BACKLOG.md) and the requirements are [docs/PRD.md](docs/PRD.md). Work goes through the `build-feature` skill, one backlog item per PR.

- Ask Ale only product decisions, one question at a time, each with a recommended answer. Decide technical details yourself and record them in the PR description.
- English everywhere: docs, commits, PRs and chat.
- Merge your own PR as soon as the task is done and CI is green (see "Git workflow"). Never commit straight to `main`.
- Every piece of research follows the `research` skill and its method ([FRAMEWORK.md](.claude/packs/research/FRAMEWORK.md)).
- Log every product decision in [docs/inception/decision-log.md](docs/inception/decision-log.md) in the same turn (`node .claude/hooks/decisions.mjs add ...`).
- `app-studio` is the harness. Read it, but never change it from here (no edits or PRs). An idea for improving the harness goes through the `harness-idea` skill, which opens an issue there. Pull harness updates only when asked, with `harness-sync`.

## App profile

Read by the app-studio harness skills and its health check. 

| Field          | Value |
| -------------- | ----- |
| App            | Band Studio OS (working title) |
| Phase          | build |
| Id prefix      | `BS` (backlog items are `BS-001`, `BS-002`, …) |
| Stack          | web plus user, with our own modules for files, text and image generation, jobs and review links |
| User           | The driver of an emergent indie or rock band; bandmates review by link |
| Repo           | https://github.com/ildruido/band-studio-os (private) |
| Release target | Render, paid small plan, EU region (Frankfurt) |
| Preview target | none during the pilot |
| Capabilities   | Identity setup, gig setup, AI pack generation, curate, approval by link, export bundle, events |
| AI plan        | Claude for text and a chosen provider for images, both through our own adapter in the worker; per-band allowance and a hard global cap in Postgres; a cost entry on every call; AI-content marking on outputs |
| AI             | on |
| Access model   | Invite-only: the free pilot bands are invited; reviewers use a private link, no account |
| Storage shape  | Postgres tables of our own for data; object storage with signed links for files |
| Decision log   | `docs/inception/decision-log.md` (stays the home for product decisions after inception) |
| AI public use  | Not needed: sign-in is invite-only. Before open sign-up is allowed, a hard global AI spend cap and a per-band allowance must exist (decide then) |

### Domain rules

- Authenticity first: generated material amplifies the band's own identity, never generic corporate polish.
- Human in the loop: the app never publishes on its own; the driver, a band member, decides every export or publish. Bandmate approvals are recorded and shown but never block, and the driver can always override (D-057).
- No raw media (images, audio) in analytics events. EU hosting; a band's data is deletable on request.
- AI public use: not needed while sign-in is invite-only; decide before open sign-up.

### Stack notes

- **Build / QA / Release / Preview:** the `web` pack: see `.claude/packs/web/STACK.md`, `QA.md` and `RELEASE.md`. Hosting is Render (paid small plan, EU). Files, image generation, jobs and review links are our own modules in `server/src/modules/` (interim until the harness has `files`, `relational` and job-queue modules; requested as app-studio issues [#485](https://github.com/ildruido/app-studio/issues/485), [#486](https://github.com/ildruido/app-studio/issues/486) and [#487](https://github.com/ildruido/app-studio/issues/487); see the architecture handoff, section 9).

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
