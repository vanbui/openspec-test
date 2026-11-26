---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "14"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-02", "ENR-04"]
---

# 08-14 Summary: admin pages read Strapi's real error shape; one approval per confirmation

Closes review B-CR-01 and B-WR-01.

## What changed

- `apps/backend/src/admin/lms/decisions.ts`: `failureStatus(error)` (the error's own `status`, then `response.status` only when the error has none; integers 100..599 only), `failureMessage(error)` (`response.data.error.message`, non-blank strings only), and `approvalDialogState(current, open)` (opens only from idle; closing returns confirm to idle and leaves saving and every outcome untouched). Confirmed against the installed `@strapi/admin` 5.51.0 `getFetchClient.mjs` (class at line 129; `new FetchError(result.error.message, { data })` then `fetchError.status = response.status` at lines 220-223).
- `approval-panel.tsx`: the catch reads `approvalOutcome(failureStatus(error) ?? 0)`, so a 409 now reaches the resolution state and refetches. A `useRef` in-flight guard stops a second POST; the confirm `Button` is rendered directly in `Dialog.Footer` (no `Dialog.Action` wrapper, which closed the dialog and reset "saving" to "idle"), and is disabled and `loading` while saving. Texts unchanged.
- `authoring/state.ts` `requestFailure` and `test-assignments/page.tsx` `failureText` use the helpers. Message texts unchanged.
- Tests: `tests/helpers/admin-fetch-error.ts` builds the real shape; `lms-admin-ui.unit` gains the helper and dialog-state cases; `lms-authoring-admin-state.unit` replaces the invented `{ response: { status } }` loop and adds the 400 server-message, 401/403, 409, 500 and network cases.

## Validation (targeted)

| Check | Result |
|---|---|
| backend `tsc`, tests `tsc` | pass |
| `lms-admin-ui.unit` + `lms-authoring-admin-state.unit` | 8/8 |
| `pnpm build` (admin production build) | pass |
| gates: modules using `failureStatus` 3; response-status reads 0; `Dialog.Action` in approval panel 0 | hold |
| `pnpm-lock.yaml` | unchanged |

Pending: the browser double-click check (exactly one `POST /lms/enrolments/{id}/approve`, saving state until the response). It runs together with 08-15's approval-panel browser check, in one Strapi session with LMS enabled.

Not run: backend integration suites and authorization matrices (no server code, route, policy or grant change), CSRM, the CSRM performance spec.

## Browser check (2026-11-18, 08-20 live journey)

In Strapi admin with LMS on, a double-click on "Confirm approval" sent exactly one `POST /lms/enrolments/{id}/approve` (200), and the entry became APPROVED.
