# Phase 1: Codebase cleanup - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-16
**Phase:** 1-Codebase cleanup
**Areas discussed:** Scope and shape, Screens and web depth, Tests and gates, Order, tools and recurrence

Q numbers refer to the brief, section 13. The operator chose the recommended option each time and added no notes.

---

## Scope and shape

**One phase or two (Q2)**

| Option | Selected |
|--------|----------|
| One phase (recommended) | ✓ |
| Split in two |  |

**Schema elements (Q3)**

| Option | Selected |
|--------|----------|
| This phase, after approval (recommended) | ✓ |
| Identify now, remove later |  |
| Remove but keep the data |  |

**Near-duplicates (Q5)**

| Option | Selected |
|--------|----------|
| Move to Architecture (recommended) | ✓ |
| Keep in this phase |  |

**Shared packages (Q6)**

| Option | Selected |
|--------|----------|
| Clean them too (recommended) | ✓ |
| Report only |  |

---

## Screens and web depth

**Web cleanup depth, given the v3.0 rebuilds**

| Option | Selected |
|--------|----------|
| Full cleanup (recommended) | ✓ |
| Lighter pass |  |

**Who decides screens and risky items (Q4)**

| Option | Selected |
|--------|----------|
| Dylan and Van by app (recommended) | ✓ |
| One decider for all |  |

---

## Tests and gates

**Test cleanup scope (Q7)**

| Option | Selected |
|--------|----------|
| Prune by named replacement (recommended) | ✓ |
| Also add coverage checks |  |
| Prune and speed up now |  |

**Full suites (Q9)**

| Option | Selected |
|--------|----------|
| Backend at start, all at end (recommended) | ✓ |
| All at start and end |  |
| Backend at start only |  |

---

## Order, tools and recurrence

**Recurrence check (Q11)**

| Option | Selected |
|--------|----------|
| CI step plus local command (recommended) | ✓ |
| CI step, billing fixed first |  |
| Separate CI job |  |

**Web plans (Q10)**

| Option | Selected |
|--------|----------|
| One after the other (recommended) | ✓ |
| At the same time |  |

**Ponytail (Q8)**

| Option | Selected |
|--------|----------|
| Skip it (recommended) | ✓ |
| Use it for the review |  |

---

## Claude's Discretion

Settled without a question: the requirement prefix (Q1), knip as a root devDependency with jscpd through `pnpm dlx` (Q8), and the replacement source for screen check 5 (part of Q4).

## Deferred Ideas

Listed in `01-CONTEXT.md`.
