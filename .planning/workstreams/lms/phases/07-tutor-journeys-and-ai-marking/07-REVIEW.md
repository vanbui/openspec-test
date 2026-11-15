---
phase: 07-tutor-journeys-and-ai-marking
reviewed: 2026-11-14T00:00:00Z
depth: standard
files_reviewed: 52
files_reviewed_list:
  - apps/backend/config/ai.ts
  - apps/backend/src/csrm/openai-compatible-client.ts
  - apps/backend/src/iam/keycloak-sync/job-handler.ts
  - apps/backend/src/index.ts
  - apps/backend/src/lms/http/academic.ts
  - apps/backend/src/lms/http/schemas.ts
  - apps/backend/src/lms/model/writing.ts
  - apps/backend/src/lms/register.ts
  - apps/backend/src/lms/writing/feedback-authority.ts
  - apps/backend/src/lms/writing/feedback-completion.ts
  - apps/backend/src/lms/writing/feedback-config.ts
  - apps/backend/src/lms/writing/feedback-context.ts
  - apps/backend/src/lms/writing/feedback-coordination.ts
  - apps/backend/src/lms/writing/feedback-deterministic.ts
  - apps/backend/src/lms/writing/feedback-generation.ts
  - apps/backend/src/lms/writing/feedback-handler.ts
  - apps/backend/src/lms/writing/feedback-intent.ts
  - apps/backend/src/lms/writing/feedback-jobs.ts
  - apps/backend/src/lms/writing/feedback-payload.ts
  - apps/backend/src/lms/writing/feedback-prompts.ts
  - apps/backend/src/lms/writing/feedback-provider.ts
  - apps/backend/src/lms/writing/feedback-schemas.ts
  - apps/backend/src/lms/writing/reads.ts
  - apps/backend/src/lms/writing/student.ts
  - apps/backend/src/lms/writing/transitions.ts
  - apps/backend/src/middlewares/csrm-development-identity.ts
  - apps/backend/src/platform/jobs/production-registry.ts
  - apps/backend/src/platform/keycloak-auth-strategy.ts
  - apps/lms/src/app/(protected)/marking/page.tsx
  - apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx
  - apps/lms/src/components/shell/mobile-navigation.tsx
  - apps/lms/src/features/access/route-registry.ts
  - apps/lms/src/features/classes/classes-service.ts
  - apps/lms/src/features/marking/feedback-controls.tsx
  - apps/lms/src/features/marking/feedback-output-schema.ts
  - apps/lms/src/features/marking/feedback-polling.ts
  - apps/lms/src/features/marking/feedback-prompt-contract.ts
  - apps/lms/src/features/marking/feedback-state.ts
  - apps/lms/src/features/marking/marking-actions.ts
  - apps/lms/src/features/marking/marking-queue.tsx
  - apps/lms/src/features/marking/marking-schema.ts
  - apps/lms/src/features/marking/marking-service.ts
  - apps/lms/src/features/marking/marking-state.ts
  - apps/lms/src/features/marking/marking-workspace.tsx
  - apps/lms/src/features/media/private-file-service.ts
  - apps/lms/src/lib/api/server-client.ts
  - apps/lms/src/lib/auth/proxy-refresh.ts
  - apps/lms/src/lib/auth/return-to.ts
  - scripts/lms/check-phase4-contract.mjs
  - apps/backend/src/platform/jobs/runner.ts
  - apps/backend/src/platform/jobs/lifecycle.ts
  - apps/backend/src/lms/scope/projection.ts
findings:
  critical: 1
  warning: 3
  info: 5
  total: 9
status: issues_found
---

# Phase 7: Code Review Report

**Reviewed:** 2026-11-14
**Depth:** standard
**Files Reviewed:** 52 (the in-scope list plus the called runner, lifecycle and projection modules, read to trace behaviour)
**Status:** issues_found

## Summary

The writing-feedback pipeline holds up under the concurrency cases I traced. The request transaction, the fixed lock order, the single-use advisory capability, the atomic completion, the generation/lease fencing, reset supersession and the SQLite writer reservation all behave as the records describe. The Student projection never carries `aiDraft*`, tutor fields or `finalScore` before release. A Tutor who owns the submission always gets the Student view. Development-bridge callers are now bound to the application their header names. The job payload, intent, lease and provider errors do not leak. The worker composition starts one worker, and an ineligible or throwing writing handler cannot disable IAM work.

Main concerns:
- The reviewed write paths (marking, publish, reset) never apply owner-first on the server. The Phase 7 UI hides self-marking only through the projection.
- Every feedback request moves the submission revision, so the workspace's next save conflicts. In first-time marking that conflict can only be resolved by discarding the local draft.
- Status polling keeps the original `scope`, so suggestions break for good after re-authentication.
- An over-capacity remote request is admitted with 202 and then fails through all retry attempts.

## Critical Issues

### CR-01: A Tutor can mark, publish and reset their own submission through the API (owner-first is enforced only by UI projection)

**File:** `apps/backend/src/lms/writing/transitions.ts:156-165` (also the `tutor-submission` predicate, `apps/backend/src/lms/scope/predicates.ts:169`)
**Issue:** `serve()` checks only that the caller is an active Tutor of the submission's class (line 160) and that a student relation exists (line 156). Nothing compares `relation(current, "student").documentId` with `caller`. The model forbids being Student and Tutor of one class *at the same time* (`model/class.ts:58-61`), but it allows moving a person from `students` to `tutors`, and their SUBMITTED essay stays linked to that class.

Scenario: a Student submits in class C, and an administrator later re-links that person as a Tutor of C (for example, a promoted teaching assistant). They then call `PUT …/marking` with a full rubric and `POST …/publish`, and release their own score. The workspace UI refuses this only because the owner receives the Student projection (`marking-service.ts:73`). That is navigation-level protection, against AGENTS.md "Navigation visibility is not authorization" and the stated owner-first rule. The feedback request path does enforce it (`feedback-intent.ts:109`), so the three reviewed transitions are inconsistent with it.
**Fix:** Refuse inside the transaction, after the locked re-read and before any write (403, with no effects):
```ts
const owner = relation(current, "student");
if (!owner || owner.documentId === caller) return fail();
```
Add integration cases for marking, publish and reset by a re-linked owner.

## Warnings

### WR-01: Requesting suggestions moves the submission revision, so the next save, publish or reset conflicts, and first-time drafts can only be discarded

**File:** `apps/backend/src/lms/writing/feedback-intent.ts:157-160`, `apps/backend/src/lms/writing/feedback-authority.ts:90`; `apps/lms/src/features/marking/marking-workspace.tsx:247-253, 270-275`; `apps/lms/src/features/marking/marking-state.ts:66`
**Issue:** The `request-link` advisory write sets `cap.data.updatedAt = new Date(…)`, so a 202 changes the submission's `updatedAt`. The workspace rebases `base` only when it confirms a *completed* bundle (`advisoryOnlyRevision`, lines 247-253). It never rebases after the request acknowledgement (lines 270-275), and never when the job ends `cancelled` or `dead-letter`.

Scenario: a Tutor opens an unmarked submission, types feedback, clicks "Request AI suggestions" and then "Save marking" while the job is pending. `marking-service.ts:176` (or the backend at `transitions.ts:165`) answers conflict. On "Compare latest marking", `sameMarkingContext` needs `base.updatedAt === latest.updatedAt || latest.markedAt`. Both are false, so "Reapply my marking" is disabled (`marking-workspace.tsx:388`) and the only way forward is "Use latest marking", which discards the draft. Publish and reset also return conflict until a completed bundle is observed. The same happens if the tab was hidden or polling paused when completion landed. The real-backend e2e test waits for completion before saving, and the fixture backend never bumps `updatedAt` on request, so neither covers this.
**Fix:** After a 202/200 acknowledgement (and after any terminal status), reread the detail and rebase when `advisoryOnlyRevision(base, row)` holds, as the completion path already does. Also, in `compare()`, treat an advisory-only newer revision as rebaseable, so "Reapply" stays available when only `aiDraft*`/`aiRequestedAt` changed.

### WR-02: Status polling keeps the original `scope`; after re-authentication, suggestions stay "unavailable" until reload

**File:** `apps/lms/src/features/marking/marking-workspace.tsx:72-85, 151, 178, 227, 231`; `apps/lms/src/features/marking/feedback-state.ts:98-106`
**Issue:** The poller is created once (deps `[initial.documentId]`) with `check: () => checkFeedback()`. That `checkFeedback` closes over the first render's `activeScope` (line 227). `scope` is a hash of the token `sub`/`jti` (`marking-service.ts:54-57`), so it changes when the user signs in again. After `compare()` → `reauthorize`, `setControls(...)` re-runs the `[controls.suggest]` effect (lines 80-85) while `activeScope` is still the old value, because `reconcile` updates it only later (line 178). The status read with the old scope is refused (`marking-service.ts:67`), and line 231 sets phase `unavailable`. That phase offers no request, retry or check action (`feedbackActions`), so suggestions cannot be used again without a page reload. Every later poller tick would also use the stale scope.
**Fix:** Keep the scope in a ref (`activeScopeRef.current`) and read it inside `checkFeedback`/`requestSuggestions`. Alternatively, give the poller `check: () => checkRef.current()` with a ref updated each render. After `reconcile`, re-run one status check, and offer "Check suggestion status" from `unavailable` when it came from a refused status read.

### WR-03: An over-capacity remote request is admitted (202) and then fails through every retry attempt

**File:** `apps/backend/src/lms/writing/feedback-intent.ts:114-115`; `apps/backend/src/lms/writing/feedback-provider.ts:78`; `apps/backend/src/lms/writing/feedback-generation.ts:96-97, 107-110`
**Issue:** The provider record says remote context admission must refuse when a request does not fit the stated capacity ("refuse remote admission"). The request transaction runs only `parseFeedbackContext` and never `fitsRemoteCapacity`. During generation, the deterministic `FeedbackContextError("over-budget")` thrown at `feedback-provider.ts:78` is caught by the generic handler and rethrown as `WRITING_FEEDBACK_FAILED`. The runner therefore retries it with backoff up to `maxAttempts`, and the job goes to `dead-letter`. Scenario: a long essay, or a small `LMS_AI_WRITING_CONTEXT_WINDOW_TOKENS` value. The Tutor gets 202, sees "in progress" through the whole backoff schedule, then "could not be prepared". A retry repeats the same cycle, and there is never a 503.
**Fix:** In the request transaction, after `parseFeedbackContext`, check every generator request with `fitsRemoteCapacity` and answer 503 before enqueueing. In `runWritingFeedbackAttempt`, treat a `FeedbackContextError` from `generate` as stale: cancel and return `"discarded"` instead of rethrowing it as a retryable failure.

## Info

### IN-01: Unexpected request faults become silent 503s

**File:** `apps/backend/src/lms/writing/feedback-intent.ts:166-172`
**Issue:** Every non-exposed error is mapped to 503 with no log line: metadata missing, `LMS_WRITING_JOB_SUMMARY_INVALID`, deadlocks, `SQLITE_BUSY`, and capability faults such as `LMS_ADVISORY_WRITE_NOT_GUARDED`. An operator cannot tell configuration faults apart from contention.
**Fix:** Log one sanitized line with the error *code/name* only (no payload, intent or SQL), for example `lms.writing-feedback request outcome=unavailable code=LMS_WRITING_JOB_SUMMARY_INVALID`.

### IN-02: Unset provider configuration serves fixture "suggestions" in any runtime (recorded decision, questioned)

**File:** `apps/backend/src/lms/writing/feedback-config.ts:94`; `apps/backend/src/lms/writing/feedback-deterministic.ts:30-40`
**Issue:** The default of `deterministic` is recorded in the provider record, so it is not reported as a defect. Still, a production instance with LMS enabled and no `LMS_AI_WRITING_PROVIDER` will show "AI suggestions ready" with a correction identical to the essay and every criterion at its lowest tier. The output is advisory, so no stated rule is broken. However, adopting the rubric yields the minimum score.
**Fix:** Consider making the deterministic mode available only in the development runtime (`resolveRuntimeMode`), and returning `unavailable` elsewhere when no provider is configured.

### IN-03: The comment about off-mode churn no longer holds when only writing feedback is eligible

**File:** `apps/backend/src/index.ts:127-131`; `apps/backend/src/platform/jobs/runner.ts:72-77`
**Issue:** When Keycloak provisioning is off but writing feedback is eligible, the single worker starts. Persisted `iam/keycloak-sync` jobs are then claimed and deferred on every poll (`releaseReservation`). This is harmless and refunded, but it contradicts the comment's "avoids claim/refund/defer churn".
**Fix:** Correct the comment, or filter claims to applications that have an eligible handler.

### IN-04: Dead and duplicated contract code

**File:** `apps/backend/src/lms/writing/feedback-context.ts:80-102, 168, 172-180`; `apps/lms/src/features/marking/feedback-output-schema.ts`; `apps/lms/src/features/marking/feedback-prompt-contract.ts`
**Issue:**
- `prepareFeedbackContext` and the `identity` digest are never consumed at runtime. The pipeline uses `writingFeedbackInputDigest` instead, which has its own second `canonicalJson` (`feedback-coordination.ts:167`).
- The two LMS files are runtime-unused copies of the backend output and prompt contract, recorded as 07-06 offline preparation. They can drift silently; for example, the tier ceiling is hard-coded instead of coming from `maxTiersPerCriterion`.

**Fix:** Remove the unused backend export and digest, or route them through one canonical helper. Mark the LMS copies as evaluation fixtures, or derive them from one shared source.

### IN-05: A late request response after a concurrent reset briefly resurrects a "queued" state

**File:** `apps/lms/src/features/marking/marking-workspace.tsx:263-275`
**Issue:** `requestSuggestions` checks only the marking epoch (`epoch.current`), not the feedback epoch, and Reset is not disabled while a request is in flight. If the request commits before the reset, the reset response clears the feedback state first. The late 202 is then applied and shows "AI suggestions queued" for a job the reset already cancelled and unlinked. The state corrects itself on the next poll (null latest).
**Fix:** Capture `feedbackRef.current.epoch` at the start and ignore the response if it changed, as `checkFeedback` already does. Alternatively, disable Reset while `feedbackBusy`.

---

_Reviewed: 2026-11-14_
_Reviewer: gsd-code-reviewer_
_Depth: standard_

## Fix status (2026-11-14)

| Finding | Status | Change |
| --- | --- | --- |
| CR-01 | Fixed | `transitions.ts` refuses marking, publish and reset with 403 under the transition lock when the caller is the submission's student. Decision: fail closed. The earlier Tutor endpoint case that let a Tutor mark and reset their own writing (hidden only by projection) now asserts 403 and no write; the owner-first Student projection on read is unchanged. |
| WR-01 | Fixed | After an acknowledged new intent the workspace rereads the detail and rebases on the advisory-only revision (`advisoryOnlyRevision`), so the next save, publish or reset uses the current revision. Unit regression added. |
| WR-02 | Fixed | Status, detail and request calls read the current scope through a ref, so re-authentication reaches the poller. |
| WR-03 | Fixed | `writingFeedbackFitsCapacity` runs at admission; an input the provider can never accept is 503 before any job. |
| IN-01 | Fixed | Unexpected request faults log one fixed code before the safe 503. |
| IN-03 | Fixed | Comment corrected. |
| IN-02 | Open, operator decision | The deterministic default is the recorded decision; changing it (for example making an unconfigured production instance unavailable) is a provider decision for the operator. |
| IN-04 | Deferred | Dead or duplicated contract helpers; cleanup for a later plan. |
| IN-05 | Deferred | A late request response after a concurrent reset can briefly show "queued"; the next status read corrects it. |

Validation of the fixes, both engines: the writing feedback units, request, handler, races, Tutor and Student writing endpoints, domain writing and the LMS authorization matrix: 825 tests, 823 passed, 2 failed (the old self-marking expectation and its parent); after updating it the Tutor endpoint file 14/14. The request integration gained an owner-first case (request, marking, publish and reset all 403, zero effects) on both engines. LMS marking units 336/336 (29/29 workspace), LMS lint clean, suggestion E2E journeys 6/6.
