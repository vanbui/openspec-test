# Phase 4: Architecture - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-17
**Phase:** 4-Architecture
**Areas discussed:** How much code moves; Skill, ADRs and docs; Boundary enforcement; Tests and running order

An asterisk marks the option that was recommended.

---

## How much code moves

| Question | Options presented | Selected |
|----------|-------------------|----------|
| How far to move code | Through shared modules*; Stop after the backend; Decide and enforce only; Everything accepted | Through shared modules |
| CSRM AI jobs (A7) | Defer to deployment design*; Move them now; Merge the registries only | **Move them now** |
| A failed or interrupted job | Resume once, no auto-retry*; Mark as failed, analyst retries; Use the runner's automatic retries | Resume once, no auto-retry |
| Request bodies (A8) | Merge only, keep the order*; Merge and check sign-in first; Leave for a later phase | Merge only, keep the order |
| LMS schemas (A10) | Generate it from the spec*; Read the spec at runtime; Keep the copy and its check | Generate it from the spec |

**Notes:** Moving the CSRM jobs went against the recommendation. The follow-up question on failed and interrupted jobs set the limit of the behaviour change.

---

## Skill, ADRs and docs

| Question | Options presented | Selected |
|----------|-------------------|----------|
| Running the architecture skill | Agent follows its method*; You run the skill yourself; Skip it, use the brief's list | Agent follows its method |
| Domain docs | Map plus one per product*; One CONTEXT.md with sections; Leave the docs for later | Map plus one per product |
| Which decisions get an ADR | Only lasting decisions*; One for every candidate; One per area | Only lasting decisions |
| Who decides shared code | Van decides, Dylan is told*; Both must agree; Split by folder | Van decides, Dylan is told |

---

## Boundary enforcement

| Question | Options presented | Selected |
|----------|-------------------|----------|
| Existing checks | Add beside them*; Replace where they overlap | Add beside them |
| Backend direction | Platform, identity, products*; Same, and split iam from keycloak; Only keep products apart | Platform, identity, products |
| `csrm/` and `api/csrm-*` | Move the few worst modules*; Move everything; Set the rule, move nothing | Move the few worst modules |
| Strictness | Block new ones from day one*; Warn until zero | Block new ones from day one |

---

## Tests and running order

| Question | Options presented | Selected |
|----------|-------------------|----------|
| Harness speed-up | First plan of Phase 4*; Separate quick task before it; Not now | First plan of Phase 4 |
| Full suites | Once at the end, plus backend midway*; Once at the end; After every backend plan | Once at the end, plus backend midway |
| Plan order | One after another*; Web beside backend | One after another |
| New candidates | Small ones in, rest deferred*; Explore before planning the rest; Defer all of them | Small ones in, rest deferred |

---

## Claude's Discretion

Shown as defaults before the context was written, and accepted: requirement ids, visual UI left to v3.0, unchanged `global::` names, the scope of `CLEAN-05`, the knip aliases, ADR numbering from 0013, and R-08-36 narrowing instead of closing.

## Deferred Ideas

- Checking sign-in before parsing uploads (R-08-04)
- Configuration store refresh, the re-scan scheduler and the reminder run across processes
- Moving the rest of CSRM's domain logic out of `api/`
- A shared `packages/ui`
