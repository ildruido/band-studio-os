# BS-040: idempotency keys (Claude API part)

Status: **Claude API part done** (desk check, read 2026-12-16). The image providers are still to check with BS-001; that part waits for the image key.

## Answer

**The Claude API does not accept an idempotency key on the Messages endpoint.** Plan for it as if no provider does (the assumption D-063 already made): a hard crash in the middle of a call can cost one duplicate text call. Our own ledger (`job:step`, written as `started` before the call and `done` after) is what prevents charging a finished step twice; it cannot prevent a repeat of a call that was in flight.

## Evidence

| Check | Result | Source |
| --- | --- | --- |
| The Create a Message reference lists its request headers | `anthropic-version`, `anthropic-beta`, `x-api-key` and a workspace header; no idempotency header, and the word does not appear on the page. | [Create a Message](https://platform.claude.com/docs/en/api/messages/create) |
| The docs say it outright for other endpoints | "No endpoint accepts an `Idempotency-Key`" (plugins API); "There is no idempotency key" (session webhook caller); "no endpoint takes an `Idempotency-Key`" (tag API). Not a statement about Messages itself, but it shows the platform has no such header. | [Plugins API troubleshooting](https://platform.claude.com/docs/en/manage-claude/plugins-api/troubleshooting), [Claude tag API](https://platform.claude.com/docs/en/manage-claude/claude-tag-api) |
| The official SDKs | The TypeScript SDK source has no idempotency option. The Ruby SDK still has an `idempotency_key` option, but its own comment says "Deprecated: this option has no effect and will be removed in a future major version". | [Ruby SDK request options](https://github.com/anthropics/anthropic-sdk-ruby/blob/main/lib/anthropic/request_options.rb) |
| The errors page | Describes status codes and request ids only; nothing about duplicate protection. | [Errors](https://platform.claude.com/docs/en/api/errors) |

Absence from documentation is not proof that the server ignores the header. I did not send a real call to test it (no API key in this environment, and a test would only show "no visible error").

## What this means for the build

- Do not send an `Idempotency-Key` to Claude and do not rely on one. Keep the `job:step` ledger as the only guard (D-063).
- The cost of the gap is small for text: one repeat call per hard kill, at most the worker's concurrency (3) in flight. A clean stop on deploy (BS-039) avoids most of these.
- Request ids (`request-id` response header) can be stored in the cost entry for tracing a duplicate afterwards. This is a suggestion for BS-012, not built here.

## Follow-ups

- Image providers: check with BS-001 (needs the image key). The acceptance criterion for BS-040 stays open for that part.
