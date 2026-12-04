# lms: Phase 20 development sign-in personas (decision 8)

**Status:** Proposed 2026-11-28 by the lms workstream (v2.0 Phase 20). **Decided by the operator on 2026-11-28: option A, persona table as written** (see "Operator decision").
**Affected workstreams:** `lms` (seeds and the development identity chooser), `iam` (the local realm import gains users, and the midPoint journey check pins the realm digest), `csrm` (named because the seed and fixture subjects live in shared backend code; no CSRM person, role or fixture changes).
**Roadmap decision:** §9 decision 8 (REPORT.md §7, decision 8), "New sign-in personas". It amends `docs/contract-gaps/lms-domain-seeds-people.md` (the four D-27 people). Requirement QA-08; finding LUAT-055; milestone acceptance criterion 2.
**Context:** `.planning/workstreams/lms/phases/20-parents-families-and-consent/20-CONTEXT.md`, P20-18 and P20-19.

## Gap

The development identity chooser signs in Student One, Student Two, Tutor One and Tutor Analyst only. There is no younger or older Student, no second Tutor for a class, no parent and no brand-new Student, so the family journeys, empty states and the isolation checks with a parent persona (success criterion 6) can't run (LUAT-055).

## Options

| | What |
|---|---|
| **A** | Add the five personas below with Phase 20, when the Parent Role exists (the REPORT's recommendation) |
| B | Add the four Student and Tutor personas now and the parent later |
| C | Defer all five |

## Recommendation: option A

Loaded only with `IDAMBOX_SEED_LMS=true` and the development identity on, as the D-27 people are. Each gets a fixed Keycloak subject in `apps/backend/src/keycloak/development-fixture-subjects.ts` and a matching user in `docker/keycloak/import/idambox-realm.json` (the two files change together).

| Persona | Email | Subject (suffix) | Seeded state |
|---|---|---|---|
| Year 2 Student ("Pip Ngata") | `lms.student.year2@idambox.com` | `…e15` | Year 2 profile; Student in the UAT2 English Grade 2 class (c1); AI consent recorded |
| Year 11 Student | `lms.student.year11@idambox.com` | `…e16` | Year 11 profile; Student in the UAT2 GA Grade 7 class (c4), the highest level the reference data has until decision 10 (Phase 25); AI consent recorded |
| Tutor Two | `lms.tutor.two@idambox.com` | `…e17` | Tutor of c1 and c3 alongside Tutor One (a second Tutor per class) |
| Parent One | `lms.parent@idambox.com` | `…e18` | Parent Role; ACTIVE guardian links to Student One and the Year 2 Student (two children in different classes); has recorded their consents |
| New Student | `lms.student.new@idambox.com` | `…e19` | Active, no classes, no work, no consent: the empty states |

Existing people, their classes and subjects are unchanged. The web chooser (`apps/lms/src/lib/auth/development-adapter.ts`, `apps/lms/src/lib/testing/actors.ts`) lists the five after the four existing people. The midPoint journey check's realm digest pin (`docker/midpoint/e2e/journey-seed.test.mjs`) is refreshed in the same change, as 03-12 did; realm clients, roles and settings are unchanged, and tracked provisioning and token-verification flags stay false.

## Operator decision

Operator decision: option A — vanbui — 2026-11-28 — all five personas, table as written.
