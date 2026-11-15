# Phase 8: Enrolment, exam links and admin authoring - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-11-15
**Phase:** 08-enrolment-exam-links-and-admin-authoring
**Areas discussed:** public enrolment page, approval UI, exam-link token semantics, exam page, admin entry and conditional registration, provider settings, contract-gap batching, validation
**Method:** unattended; the pilot chose the recommended option in each area.

## Approval UI

| Option | Description | Selected |
|--------|-------------|----------|
| Content Manager side panel on `lms-enrolment` | Uses the existing admin route; no new page | ✓ |
| Dedicated admin page listing pending leads | More UI, duplicates the Content Manager list | |
| Approval in `apps/lms` | Needs an LMS administrator role, which D-26 sends to the backlog | |

## Exam-link token transport

| Option | Description | Selected |
|--------|-------------|----------|
| Path `exam/[token]`, header to Strapi, no cookie | Matches the roadmap path; no session (D-17) | ✓ |
| Fragment exchange into an exam-scoped cookie | Closer to the source; a cookie behaves like a session | |
| Token in Strapi query strings | Leaks into logs | |

## Exam token lifetime

| Option | Description | Selected |
|--------|-------------|----------|
| 48 h unredeemed, then test time limit plus grace once redeemed | Short-lived without cutting off a started test | ✓ |
| One fixed lifetime | Can cut a started test short | |

## Exam-link results

| Option | Description | Selected |
|--------|-------------|----------|
| Submitted confirmation only | Fails closed (release gate) | ✓ |
| Show score after submit | Product decision not taken | |

## Admin registration when LMS is disabled

| Option | Description | Selected |
|--------|-------------|----------|
| Server routes registered only when enabled; admin UI follows the server | Stale admin build cannot reach LMS behaviour | ✓ |
| Build-time flag only | Admin and server can disagree | |

## Server-side custom field

| Option | Description | Selected |
|--------|-------------|----------|
| Keep the field type registered always; gate only the input component | Registered LMS schemas use it (D-02) | ✓ |
| Unregister with LMS off | Boot fails for registered LMS schemas | |

## Contract-gap batching

| Option | Description | Selected |
|--------|-------------|----------|
| Two records written in the first plan; one operator stop | One stop covers the phase | ✓ |
| A record per plan | Several stops | |

## Claude's Discretion
- Exact exam route paths and header name; admin page layout; module split of the ported authoring code.

## Deferred Ideas
- Tutor authoring in the web app (ADM-02); impersonation (ADM-01); apply-window panels and branding guard; results for exam-link takers.
