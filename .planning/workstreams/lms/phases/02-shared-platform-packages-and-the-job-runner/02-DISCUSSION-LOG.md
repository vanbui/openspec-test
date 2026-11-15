# Phase 2: Shared platform packages and the job runner - Discussion Log

> Audit trail only. Planning and implementation use `02-CONTEXT.md`.

**Date:** 2026-10-22
**Workstream:** lms
**Method:** Non-interactive by explicit operator instruction. No questions were presented and no operator answers or approvals are implied. All relevant gray areas were considered in one pass using the prescribed source precedence.
**Areas:** approval coverage; package boundaries; credential compatibility; screenshot sequencing; theme enforcement; durable queue transition; provider configuration; verification.

## Fixed instructions

Carry forward D-01..D-30 without reopening them. The first future plan prepares every Phase 2 contract-gap record and stops for approval; the job record names `csrm` and `lms`. Capture screenshots before token changes and require an unchanged after set before any token-move commit. Keep Keycloak flags false in tracked configuration. Use stubbed providers/local storage with no real Resend or S3 calls. Source access is read-only; writes stay in this repository. Leave all files uncommitted and stop after discussion artifacts.

## Choices and rationale

| Area | Selected | Alternative considered | Rationale |
| --- | --- | --- | --- |
| Approval coverage | Complete batch plus manifest, then stop | Approve only the new job schema and discover other gaps later | Indirect JDL, identity, configuration and specification changes affect shared consumers too. Approval cannot be inferred. |
| Package boundary | Shared cores with consumer-owned adapters | Move all CSRM auth/transport/domain code together | Reuse must preserve tested CSRM semantics and keep application schemas and refusal vocabulary independent. |
| Credential headers | Preserve current CSRM contract; flag any desired change for approved reconciliation | Replace CSRM headers during extraction | The observed outer service-token gate and user-token header are existing behavior; D-10 forbids importing the source BFF token, not undocumented compatibility changes. |
| Screenshot sequence | Freeze/capture before token inputs change, compare identical after set | Capture after extraction and call it a baseline | Only a preserved before set proves no visual change. Missing evidence blocks the move. |
| Theme enforcement | Shared semantic mapping, scoped values and focused lint exemptions | Broad exemptions or feature recolouring | ADR 0009 requires enforceable semantics and unchanged CSRM output. |
| Queue migration | Idempotent durable-intent transition; keep old collection registered | Drop the old schema when changing workers | Phase 1 proved schema unregistration drops stored tables/data on both database engines. |
| Worker eligibility | Per-application dispatch gates with preserved identity provisioning gate | Tie all Keycloak revocations to LMS enablement | Shared identity deactivation must continue protecting every application. |
| Storage selection | One shared provider with compatible CSRM inputs and application paths | Configure separate upload providers independently | The shared Strapi upload plugin has one provider; conflicting selections must fail visibly. |
| Mail providers | Typed backend service with injected stub and observable failures | Import source identity/alert infrastructure and live defaults | The approved scope is common delivery with no external calls during this phase. |
| Verification | Standing gate in every plan, plus targeted proofs and screenshot evidence | Put the gate only at the phase end | The operator requires each plan to name its gate and preserve its approval dependencies. |

## Evidence and limits

Read the migration brief, Phase 2 scope/standing gate, inventory/map, ADRs 0008/0009, workstream project/requirements/roadmap/state, prior phase context and approval precedent. Inspected current auth/transport, worker/outbox/storage seams and source theme/mail files read-only. Phase 1's dated completion is authoritative over stale pending summaries. No matching todos or pre-discussion hooks were returned. No implementation, approval, screenshot capture or runtime gate was performed.

## Implementation Discretion

Internal exports/build details, module names, validated payload layout and test organisation remain for research/planning within the recorded contracts. Persistent schema, JDL and specification deltas require batch coverage and approval.

## Deferred Items

Keep LMS domain/endpoints/shell/journeys in their assigned phases. Do not add source package ports, deployment, destructive old-table retirement or public queue administration to this phase. No new feature was accepted.

## Outcome

Created `02-CONTEXT.md` and this log for review. Contract approval remains pending. Stop here without planning, state updates, staging or commits.
