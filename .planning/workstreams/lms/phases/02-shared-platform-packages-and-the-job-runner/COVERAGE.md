# Phase 2 — Source coverage and dependency audit

Status: planning coverage complete; implementation, approval and runtime evidence pending. D-01..D-30 remain fixed. No requirement is marked done.

## Multi-source coverage

| Source | ID / item | Plans | Status |
| --- | --- | --- | --- |
| GOAL | Shared packages, common runner/mail/storage and unchanged CSRM within nine-item Phase 2 scope | 02-01..18 | COVERED |
| REQ | PKG-01 | 02-01, 02-03, 02-09, 02-18 | COVERED |
| REQ | PKG-02 | 02-01, 02-04, 02-05, 02-18 | COVERED |
| REQ | PKG-03 | 02-01, 02-06, 02-07, 02-18 | COVERED |
| REQ | PKG-04 | 02-01, 02-02, 02-08, 02-09, 02-18 | COVERED |
| REQ | PKG-05 | 02-01, 02-10, 02-11, 02-12, 02-14, 02-18 | COVERED |
| REQ | PKG-06 | 02-01, 02-13, 02-14, 02-18 | COVERED |
| REQ | PKG-07 | 02-01, 02-15, 02-18 | COVERED |
| REQ | PKG-08 | 02-01, 02-16, 02-17, 02-18 | COVERED |
| CONTEXT | P2-01 | 02-01 | COVERED |
| CONTEXT | P2-02 | 02-01, 02-07, 02-10, 02-13 | COVERED |
| CONTEXT | P2-03 | 02-01, 02-07, 02-10, 02-13, 02-18 | COVERED |
| CONTEXT | P2-04 | 02-01 | COVERED |
| CONTEXT | P2-05 | 02-01, 02-03 | COVERED |
| CONTEXT | P2-06 | 02-03, 02-04, 02-06 | COVERED |
| CONTEXT | P2-07 | 02-04, 02-05 | COVERED |
| CONTEXT | P2-08 | 02-06, 02-07 | COVERED |
| CONTEXT | P2-09 | 02-01, 02-06, 02-07 | COVERED |
| CONTEXT | P2-10 | 02-02, 02-08 | COVERED |
| CONTEXT | P2-11 | 02-02, 02-08 | COVERED |
| CONTEXT | P2-12 | 02-02, 02-08, 02-18 | COVERED |
| CONTEXT | P2-13 | 02-08, 02-09 | COVERED |
| CONTEXT | P2-14 | 02-09 | COVERED |
| CONTEXT | P2-15 | 02-01, 02-10, 02-11, 02-12 | COVERED |
| CONTEXT | P2-16 | 02-11, 02-12, 02-14 | COVERED |
| CONTEXT | P2-17 | 02-01, 02-10, 02-11, 02-12, 02-14 | COVERED |
| CONTEXT | P2-18 | 02-01, 02-10, 02-13, 02-14 | COVERED |
| CONTEXT | P2-19 | 02-11, 02-12, 02-13, 02-14, 02-18 | COVERED |
| CONTEXT | P2-20 | 02-01, 02-15 | COVERED |
| CONTEXT | P2-21 | 02-01, 02-16, 02-17 | COVERED |
| CONTEXT | P2-22 | 02-16, 02-17 | COVERED |
| CONTEXT | P2-23 | 02-01, 02-02, 02-03, 02-07, 02-15, 02-18 | COVERED |
| CONTEXT | P2-24 | 02-01, 02-02, 02-04, 02-05, 02-07, 02-09, 02-12, 02-14, 02-15, 02-16, 02-17, 02-18 | COVERED |
| CONTEXT | P2-25 | 02-18 | COVERED |
| RESEARCH | Small configured auth core; lazy config/token stripping, proxy cookies, local CSP/literal matcher | 02-04/05 | COVERED |
| RESEARCH | Generic schema transport; local CSRM errors/dual headers; approved LMS outer strategy | 02-01/06/07 | COVERED |
| RESEARCH | Manifest-first baseline, current light UI under both OS preferences, complete computed tokens | 02-02/08 | COVERED |
| RESEARCH | Linotte direct-class versus Geist variable mismatch, invoked style guard and dedicated package-local browser/server fixture for contrast/axe | 02-08/09 | COVERED |
| RESEARCH | DB-time atomic claims/fences, scoped dedupe, retries/dead-letter and eligibility | 02-10..12 | COVERED |
| RESEARCH | Hidden old outbox relation/uniqueness/lock/deletion/boot coupling, retained schema and idempotent transfer/rollback | 02-01/10/13/14 | COVERED |
| RESEARCH | Typed injected mail, missing-config failure with nonfatal boot | 02-15 | COVERED |
| RESEARCH | One private provider, conflict rejection, legacy config/reads, namespaces and record authorization | 02-16/17 | COVERED |
| RESEARCH | Explicit exports/strict configuration, provenance, executor-static versus orchestrator-runtime gates | every plan; 02-03/18 | COVERED |

No missing in-scope item. Exclusions follow context: domain/JDL merge, LMS endpoints/shell, future marking handlers/authoring ports, math-markdown/grading ports, source data migration, deployment and legacy collection retirement remain in their assigned later scope.

## Dependency graph and ownership

| Wave | Plans | Creates / proves |
| --- | --- | --- |
| 1 | 02-01 | Prepare the complete contract-gap batch and stop for approval |
| 2 | 02-02, 02-03 | Freeze the CSRM visual matrix and capture its baseline; Enable shared packages and strict reusable configuration |
| 3 | 02-04 | Extract configured authentication and refresh behavior |
| 4 | 02-05 | Move CSRM onto shared auth and proxy helpers |
| 5 | 02-06 | Extract the generic server-only typed Strapi client |
| 6 | 02-07, 02-08 | Implement the approved LMS outer identity seam and security contract; Extract scoped themes with unchanged CSRM visual output |
| 7 | 02-09, 02-10 | Enforce semantic styling and prove both themes in isolation; Add the approved job collection and physical invariants |
| 8 | 02-11 | Implement atomic scoped enqueue and ownership-fenced transitions |
| 9 | 02-12 | Dispatch typed jobs with flags, retries and bounded shutdown |
| 10 | 02-13 | Transfer old outbox intent idempotently before dispatch |
| 11 | 02-14 | Activate Keycloak sync on the platform runner with existing guarantees |
| 12 | 02-15 | Provide the common injected transactional mailer |
| 13 | 02-16 | Generalise one private upload provider and compatible configuration |
| 14 | 02-17 | Generalise private delivery with application isolation and legacy reads |
| 15 | 02-18 | Close Phase 2 from measured evidence and accept implemented ADRs |

02-01 ends at an operator checkpoint. Pending approval blocks all implementation. 02-02/03 are independent after approval. Token edits require actual 02-02 before evidence, not merely its prepared harness. Shared CSRM manifests/lock and backend index/config writes are serial dependencies. Same-wave 02-07/08 and 02-09/10 have no shared write paths. Reserved T-02-SC repeats by design; all other T-02-01..36 IDs are unique.

## External capability surface

This captures integrate/opt-out disposition within fixed scope, without adding product work.

| Surface / operation | Disposition | Reason / plans |
| --- | --- | --- |
| Keycloak sign-in, token refresh, session, safe return | Integrate | Configured core 02-04/05; app CSP/matcher/dev attestation local |
| Verified user header → Strapi shared effective access | Integrate approved delta | 02-01/06/07; keep CSRM outer credential and app/grant/record binding |
| Keycloak disable user / end sessions | Integrate first typed handler | 02-13/14; IAM provisioning gate, injected proofs |
| Existing IAM provisioning/password/registration flows | Preserve owner | No source identity flow added |
| Transactional mail send typed message/result | Integrate | 02-15; compatible transport, explicit default stub |
| Mail contacts/audiences/templates/broadcast/webhooks | Opt out | Not required by transactional service or Phase 2 |
| Private local upload put/read/remove/delivery | Integrate | 02-16/17; one provider, app roots, CSRM policy/legacy reads |
| S3 private upload/read/delete contract | Integrate with injection | 02-16/17; encryption/privacy/signed bounded reads; no real calls |
| S3 public buckets/browser uploads/infrastructure lifecycle | Opt out | No public object authority or provisioning in scope |
| Public job-management HTTP API | Opt out | Existing authenticated admin/operator facilities suffice |
| OpenAPI header/security and consumer generation | Integrate approved delta | 02-01/07; no LMS domain operation |
| Source BFF/static token, alternative queue/cloud storage/alerts | Opt out | Fixed migration dispositions and one production API boundary |

## Assumption delta and edge predicates

General auth/transport/provider contracts become shared modules with CSRM adapters as supported variants. CSRM vocabulary or credentials do not become shared defaults. Old outbox retention is deliberate compatibility: unregistering drops persisted tables and identity lock/invariant/deletion behavior still references it. No implicit legacy retirement.

Preliminary edge classification left PKG-01/02/06/07 unclassified. This remains a flagged classification limitation, not proof that requirements or tests are optional. Concrete predicates below follow observed behavior and fixed sources. Any remaining unsupported semantic choice is flagged in 02-01 for approval before implementation.

| Requirement | Concrete predicate / residual flag | Proof |
| --- | --- | --- |
| PKG-01 | Strict exports resolve; package→application/schema imports refuse; empty discovered package set fails | 02-03 resolution/negative fixtures |
| PKG-02 | Exact expiry/margin equality preserved, no session credential, malformed config/return refuse, consumer isolation | 02-04/05 second configuration and proxy/cookie tests |
| PKG-03 | Concurrent users never share credentials; malformed header/base refuses; exact CSRM credential conjunction preserved | 02-06/07 schema/header/concurrency fixtures |
| PKG-04 | Empty/incomplete theme or encoded unknown selector refuses; exact allowed selection; unchanged frozen screenshots | 02-08/09 token/lint/visual fixtures |
| PKG-05 | Empty queue safe, due-time equality eligible, lease equality expired, stable ordering, scoped dedupe, disabled attempts unchanged | 02-11/12 both-engine tests |
| PKG-06 | Unclassified edge category retained; old-fleet quiescence is an operator prerequisite, never inferred from rows | 02-01 checkpoint, 02-13/14 crash/partial/restart/rollback proofs |
| PKG-07 | Unclassified edge category retained; missing config fails delivery/nonfatal boot; stub clearly identified; no implicit duplicate retry | 02-15 error/timeout/concurrency fixtures |
| PKG-08 | Repeat remove idempotent, concurrent writes isolated, wrong app/encoded traversal refuses before bytes, legacy reads retained | 02-16/17 local/provider/isolation fixtures |

Package provenance is bounded to current direct versions, including declared direct existing browser/axe development pins for the isolated token fixture. Any genuinely new external dependency requires concrete rationale, legitimacy audit and blocking operator review before installation. High threats block completion under ASVS level1.

Approval proposal-record digests remain immutable while authorized sequenced implementation progress is tracked separately from the reviewed initial tree. Approved implementation does not require live-tree equality to the initial snapshot. Material contract amendments and unrelated drift still block.

