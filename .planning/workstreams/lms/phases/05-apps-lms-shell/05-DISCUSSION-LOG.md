# Phase 5: `apps/lms` shell - Discussion Log

> **Audit trail only.** Planning and implementation use `05-CONTEXT.md`; this log preserves the alternatives and rationale.

**Date:** 2026-11-09
**Workstream:** lms
**Mode:** Explicit operator-directed non-interactive discussion; every area selected.

No questions were submitted and no answer or approval is attributed to the operator. Each selection below is an unattended resolution made within the stated fixed decisions. The explicit instruction to stop after context overrides chaining and commit behavior.

Areas resolved: precedence/approval boundaries; application/authentication; access/membership/navigation; four server-rendered pages; typed transport; themes/contrast/visual evidence; accessibility; per-plan gates and host.

## P5-01 — Which typography instruction governs?

| Option | Selected |
| --- | --- |
| Use the existing operator-amended system sans stack. | Yes |
| Reintroduce Linotte from older scope wording. | No |

**Resolution:** Use the existing operator-amended system sans stack.

**Rationale and follow-up:** The dated 2026-10-23 amendment and accepted ADR 0009 explicitly govern Phase 5. This flags inherited D-12/SHELL-03 wording without reopening the decision.

## P5-02 — When may shared tokens and contracts change?

| Option | Selected |
| --- | --- |
| Prepare one complete reviewable batch and require operator approval before implementation. | Yes |
| Treat unattended context capture or prior phase approval as approval. | No |

**Resolution:** Prepare one complete reviewable batch and require operator approval before implementation.

**Rationale and follow-up:** Shared changes affect csrm and lms. Prior approvals cover their reviewed surfaces only. No approval is fabricated and no gap record is created in this session.

## P5-03 — What may this session write or invoke?

| Option | Selected |
| --- | --- |
| Write the two discussion artifacts in this repository and stop. | Yes |
| Commit, update operational settings or continue the workflow. | No |

**Resolution:** Write the two discussion artifacts in this repository and stop.

**Rationale and follow-up:** The operator explicitly forbids commits, external writes, source writes and planning. Disposable outputs in subsequent work must also remain inside the repository.

## P5-04 — How large should the initial application scaffold be?

| Option | Selected |
| --- | --- |
| Use the workspace stack and only shell dependencies, with port 3001. | Yes |
| Port the complete source web dependency tree or choose callbacks dynamically. | No |

**Resolution:** Use the workspace stack and only shell dependencies, with port 3001.

**Rationale and follow-up:** D-28 and the configured development realm establish the application names and next port; fail clearly if the port is occupied.

## P5-05 — Where do authentication and credentials belong?

| Option | Selected |
| --- | --- |
| Shared authentication core with isolated per-application adapters and cookies; server-only user bearer transport. | Yes |
| Copy the source authentication or share credential-bearing application state. | No |

**Resolution:** Shared authentication core with isolated per-application adapters and cookies; server-only user bearer transport.

**Rationale and follow-up:** The current packages already supply refresh, safe returns and a browser-safe session. CSRM authentication behavior must remain unchanged.

## P5-06 — Where do visitors and expired sessions land?

| Option | Selected |
| --- | --- |
| Sign-in for visitors, dashboard for signed-in users, validated implemented-route returns and bounded re-authentication. | Yes |
| Restore marketing pages or accept arbitrary same-origin destinations. | No |

**Resolution:** Sign-in for visitors, dashboard for signed-in users, validated implemented-route returns and bounded re-authentication.

**Rationale and follow-up:** D-23 drops marketing and the package return validator supports a restricted allowlist. Refusal remains distinct from session expiry.

## P5-07 — How is development sign-in supplied?

| Option | Selected |
| --- | --- |
| Use seeded LMS people through the existing guarded bridge with mutually exclusive runtime modes. | Yes |
| Trust a browser role or enable development identity in ordinary production. | No |

**Resolution:** Use seeded LMS people through the existing guarded bridge with mutually exclusive runtime modes.

**Rationale and follow-up:** Preserve current backend header/attestation contracts and keep tracked enablement flags false. Include no-enrolment and combined-membership fixtures.

## P5-08 — How do access Functions become navigation?

| Option | Selected |
| --- | --- |
| Map recognized capability keys and operation grants to a local route registry. | Yes |
| Treat menuPath as a URL or infer access from a role label. | No |

**Resolution:** Map recognized capability keys and operation grants to a local route registry.

**Rationale and follow-up:** The current catalogue contains keys such as Classes:My Classes; the actual access route is /api/v1/me/access?application=lms.

## P5-09 — Which navigation appears now?

| Option | Selected |
| --- | --- |
| Expose Dashboard, My Classes and Profile when applicable; reserve later mappings without broken destinations. | Yes |
| Expose every granted future route immediately or require a role switch. | No |

**Resolution:** Expose Dashboard, My Classes and Profile when applicable; reserve later mappings without broken destinations.

**Rationale and follow-up:** My Classes is shared, so linked Tutors keep it without Student enrolment. Student-only destinations additionally require confirmed membership when implemented.

## P5-10 — What proves Student enrolment?

| Option | Selected |
| --- | --- |
| Propose a self-only membership boolean derived in Strapi from existing Student class links. | Yes |
| Infer enrolment from the class union, profile, birthright role or approved public lead. | No |

**Resolution:** Propose a self-only membership boolean derived in Strapi from existing Student class links.

**Rationale and follow-up:** No existing response distinguishes Student membership from tutored classes. Proposed GET /api/v1/lms/me/membership needs a csrm/lms contract record, catalogue/scope/spec/inventory/matrix coverage and actual approval. No persistent field or new entity is needed.

## P5-11 — What does the dashboard contain?

| Option | Selected |
| --- | --- |
| A welcome, up to six scoped class previews and working common-page links. | Yes |
| Port announcement feeds, progress metrics and all source dashboard widgets now. | No |

**Resolution:** A welcome, up to six scoped class previews and working common-page links.

**Rationale and follow-up:** This satisfies the shell boundary without implementing Phase 6/7 journeys or unsupported current-period queries. No partial-page count is presented as a total.

## P5-12 — Does Phase 5 profile edit data?

| Option | Selected |
| --- | --- |
| Read-only identity and available own learner fields, with explicit missing-profile and failure states. | Yes |
| Add editing, credential management or automatic profile provisioning. | No |

**Resolution:** Read-only identity and available own learner fields, with explicit missing-profile and failure states.

**Rationale and follow-up:** SHELL-06 requires viewing. Existing backend write support does not require a new material workflow in the shell. Missing learner data is not missing identity.

## P5-13 — How much class detail is included?

| Option | Selected |
| --- | --- |
| Scoped paginated classes and module summaries, supplied schedule/description and validated authorized meeting link. | Yes |
| Port viewers, roster management, learning workflows or arbitrary population. | No |

**Resolution:** Scoped paginated classes and module summaries, supplied schedule/description and validated authorized meeting link.

**Rationale and follow-up:** Use target documentIds and current projections. Future content summaries have no broken links. UI-SPEC selects exact responsive presentation.

## P5-14 — How are absence and failures shown?

| Option | Selected |
| --- | --- |
| Separate loading, empty data, missing content, access refusal, rate limit and retryable failure. | Yes |
| Convert every failure into an empty list or repeated sign-in. | No |

**Resolution:** Separate loading, empty data, missing content, access refusal, rate limit and retryable failure.

**Rationale and follow-up:** This avoids false enrolment claims, record-existence disclosures and redirect loops. Errors never expose upstream bodies or private fields.

## P5-15 — Who owns the typed API boundary?

| Option | Selected |
| --- | --- |
| Generate LMS-owned types from the shared spec and call server-only feature services through the shared transport. | Yes |
| Import CSRM generated types, add BFF handlers or fetch in pages. | No |

**Resolution:** Generate LMS-owned types from the shared spec and call server-only feature services through the shared transport.

**Rationale and follow-up:** The REST base already includes /api. Runtime validation and domain decisions stay outside JSX, and credentials/results remain request-local.

## P5-16 — When are theme and design values selected?

| Option | Selected |
| --- | --- |
| Theme is fixed at build time; the following UI-SPEC fixes both-theme visual values. | Yes |
| Add a runtime picker, new colour mode or local feature colour overrides. | No |

**Resolution:** Theme is fixed at build time; the following UI-SPEC fixes both-theme visual values.

**Rationale and follow-up:** The resolver already validates the two names. EdBright uses the amended system stack; BProton follows existing local brand-font wiring.

## P5-17 — What closes the EdBright exception?

| Option | Selected |
| --- | --- |
| Fix all five pairs under approved token changes and require an empty expected-failure list. | Yes |
| Keep Phase 2 allowances, hide samples or suppress contrast checks. | No |

**Resolution:** Fix all five pairs under approved token changes and require an empty expected-failure list.

**Rationale and follow-up:** ROADMAP criterion 6 requires four text pairs at least 4.5:1 and focus at least 3:1. Exact values are reserved for UI-SPEC. All seven existing measured pairs must pass for both themes.

## P5-18 — What visual evidence is acceptable?

| Option | Selected |
| --- | --- |
| Pinned-clock double captures with unstable-cell refusal, frozen CSRM before/after and real LMS builds in both themes. | Yes |
| Reuse historical exceptions or accept after-only screenshots. | No |

**Resolution:** Pinned-clock double captures with unstable-cell refusal, frozen CSRM before/after and real LMS builds in both themes.

**Rationale and follow-up:** Operator decision 4 requires deterministic evidence before reuse of the visual matrix. BProton values and CSRM rendering remain unchanged.

## P5-19 — What shell interactions and accessibility checks are required?

| Option | Selected |
| --- | --- |
| Persistent desktop navigation, accessible mobile disclosure/drawer, keyboard/focus checks, axe and responsive state coverage. | Yes |
| Client-render every page or verify only the happy desktop state. | No |

**Resolution:** Persistent desktop navigation, accessible mobile disclosure/drawer, keyboard/focus checks, axe and responsive state coverage.

**Rationale and follow-up:** Minimal client islands handle interaction only. Check both themes at 375x812 and 1440x900 plus narrow 320 px reflow; exact layout values belong in UI-SPEC.

## P5-20 — Where is the standing gate required?

| Option | Selected |
| --- | --- |
| Explicitly in every plan, alongside targeted package/LMS checks and conditional performance reruns. | Yes |
| Run only targeted checks or rely on one final-phase reminder. | No |

**Resolution:** Explicitly in every plan, alongside targeted package/LMS checks and conditional performance reruns.

**Rationale and follow-up:** The operator repeats the per-plan requirement and Phase 2 decision 6 makes separate full runs the standing rule. Pending approval and missing prerequisites are blocked, never passed.

## P5-21 — Which host and evidence rules govern?

| Option | Selected |
| --- | --- |
| Use current macOS and fresh isolated evidence, recorded concurrency and quiet awake-host performance runs. | Yes |
| Apply stale Windows workarounds, reuse old waivers or weaken budgets. | No |

**Resolution:** Use current macOS and fresh isolated evidence, recorded concurrency and quiet awake-host performance runs.

**Rationale and follow-up:** STATE records the macOS gate host. Preserve pnpm lockfile behavior settings and serialize harnesses sharing backend dist. No gates ran during context capture.

## Remaining discretion

Internal module/test names, request-local deduplication details and fixture organization may be selected later. UI-SPEC owns every precise visual value, including the five contrast replacements. Approval of shared changes remains pending until actually supplied.

## Deferred work

Learning/viewer journeys remain Phase 6; marking and Tutor insights remain Phase 7; enrolment/exam/admin interfaces remain Phase 8; full milestone hardening remains Phase 9. No learner-profile editor, runtime theme picker, role switch, additional role, deployment or data migration was added.

## Session disposition

Initialization found Phase 5 with no context or plans; todo lookup returned none and the pre-discussion hooks were empty. The per-workstream discuss-mode lookup had no local config file; the operator's explicit non-interactive instruction supplied the mode without configuration changes. Source/package/contract review was read-only. No network call, test, approval, implementation, commit or planning step was performed. No temporary checkpoint remains after the complete single-pass context capture. Only `05-CONTEXT.md` and this log are written; STATE and ROADMAP are left unchanged. The next separate action is `$gsd-ui-phase 5 --ws lms`, before planning.
