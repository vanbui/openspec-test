# Phase 3: Hardening - Discussion Log

> **Audit trail only.** Decisions are in `03-CONTEXT.md`.

**Date:** 2026-12-16
**Mode:** Unattended. No question was put to the operator.

| Question | Options | Selected | Why |
|---|---|---|---|
| `demo` and `iam` findings | Fix here; hand them over | Fix here, with notices | The roadmap starts the phase from a list that includes them |
| The running Demo | Contact it; prepare the change only | Prepare only | Nothing leaves the machine |
| Strapi vulnerabilities | Single overrides; upgrade `@strapi/*` | Upgrade | One upgrade replaces most overrides |
| Word import hang | Major parser upgrade; limit white space | Limit | Smaller, and it removes the reachable path |
| Full suites | Targeted only; once at the end | Once at the end | Every test passes through the upgraded framework |
