---
phase: 03-hardening
plan: 07
status: complete
completed: 2026-12-17
requirements: [HARD-07]
---

# Plan 03-07 summary: CI pins, permissions and the audit step

**A new high or critical advisory fails the CI step "Known vulnerabilities in dependencies". Accepted ones don't.**

- Actions are pinned by commit, images by tag and digest, and both workflows can only read the repository (commit `f1978f830`).
- `scripts/check-audit.mjs` compares `pnpm audit` with `scripts/audit-accepted.json`. An entry there needs an advisory id, a package and a reason, and fails once the tree no longer needs it.

## Checks

| Check | Result |
|---|---|
| The script on the tree | passes with 23 accepted |
| One entry removed and an unneeded one added | fails and names both |
| `scripts/check-audit.test.mjs` | 5 pass |
| Both workflows parse as YAML | yes |

Not checked: a run on GitHub. A newly published advisory can fail the step without any change here.
