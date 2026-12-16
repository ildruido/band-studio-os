# Exit gate report

Date: 2026-12-16. Result: **ready, with known gaps.** 9 of 11 criteria are done; 2 are partial. Ale chose to go on with the gaps (D-055).

Scores come from the files in `docs/inception/`, `docs/research/` and `docs/brief-pack/`, and the decision log, not from `status.md`. The Discovery profile changes the default list: criterion 3 is proven by `docs/research/research-plan.md`, and two criteria are added (repo setup, Product Brief Pack).

| # | Criterion | Score | Proof | What is left |
| --- | --- | --- | --- | --- |
| 1 | Product foundation | done | [product-foundation.md](product-foundation.md) | - |
| 2 | Target users and personas | partial | [personas.md](personas.md), [R-001](../research/R-001-persona-reality-check/report.md) | Verdict is "Needs primary research"; personas are provisional. Fieldwork (driver interviews, blind output test, price test) is parked (D-014, memory rule of 2026-11-26) |
| 3 | Riskiest hypotheses | done | [research-plan.md](../research/research-plan.md) (D-014) | The riskiest are ranked with tests; H-01 "feels like us" is only tested by spikes 1 and 6 and the blind test |
| 4 | Success metrics | partial | [success-metrics.md](success-metrics.md) | North Star decided (D-021). Targets are assumptions and stay open by Ale's rule |
| 5 | Constraints and non-goals | done | [constraints.md](constraints.md) | - |
| 6 | MVP and roadmap | done | [mvp.md](mvp.md), [roadmap.md](roadmap.md) | - |
| 7 | Prototype | done | [prototypes.md](prototypes.md) (v2.2, v3) | Not tried by a target user on a real phone |
| 8 | Architecture handoff | done | [architecture-handoff.md](architecture-handoff.md), with its Independent review section | Prices and seven technical points are unverified until the spikes run |
| 9 | Decision log | done | [decision-log.md](decision-log.md) | - |
| + | Repo set up on the harness | done | `CLAUDE.md`, harness 1.0.0 in `.claude/studio/lock.json` | - |
| + | Product Brief Pack | done | [docs/brief-pack/](../brief-pack/index.md) | Open items are in its `gaps.md` |

## Mismatches

- The old inception workflow had an 11th criterion (sign-off) that the autonomy rule replaced; "start building" is now the sign-off.
- `status.md` called criteria 6 to 8 by the old numbering; its table is history from now on.

## Not checked

- No target user has seen the product or a prototype; the price and the "feels like us" claim are untested.
- Legal points (privacy notice, processor agreements, AI-content labelling) are desk research, not lawyer-reviewed.

## Next steps

1. Switch the app to the build phase, with the stack the handoff recommends (web, user).
2. Write the PRD and the backlog, with the seven spikes first.
