---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "05f"
subsystem: catalogue
status: complete
requirements-completed: []
remaining: []
---

# Plan 01-05f: catalogue ownership metadata

Commit `699fc110`. Both catalogue copies gain, per Role, `application` and `birthright` (Security Analyst csrm/false, Security Analyst Agent csrm/false, Requestor csrm/true, Identity Provisioning iam/false) and `relationshipModel.RoleToApplication: "many-to-one"`. The copies are byte-identical. The contract test's capability digest is computed with exactly these keys removed and is unchanged (`e35454…5a51`), proving ids, URLs, `functionIds`, `roleIds` and memberships did not move; a new test pins the four owners. The LMS draft catalogue is untouched.

Evidence: `verify:csrm-seed` passes; `contract-catalogue`, `catalogue-reseed` and `analyst-insight-catalogue-seed` integration tests 39/39.
