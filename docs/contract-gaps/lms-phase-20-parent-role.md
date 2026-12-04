# lms: Phase 20 Parent role and guardian linking (decision 1)

**Status:** Proposed 2026-11-28 by the lms workstream (v2.0 Phase 20). **Decided by the operator on 2026-11-28: option A, items 1 to 7 as written** (see "Operator decision").
**Affected workstreams:** `lms` (owner: a third LMS Role and the family reads). `csrm` reads none of it, but the change reaches shared backend code (the LMS catalogue seed's validation, the `lms-record-scope` policy's branch selection, Role usage on the shared IdamBox User), so `csrm` is named under the shared-backend rules (`.planning/PROJECT.md`, "GSD Workstreams"). `iam`: guardian accounts are IdamBox Users created through the existing enrolment provisioning path; no IAM type, grant or SCIM change.
**Roadmap decision:** §9 decision 1 (REPORT.md §7, decision 1), "Parent role and linking". It reverses migration decision D-26 ("v1 has exactly two roles"). Requirements FAM-01, FAM-02; finding LUAT-042; capability K1.
**Context:** `.planning/workstreams/lms/phases/20-parents-families-and-consent/20-CONTEXT.md`, P20-03 to P20-09. The datamodel, operations and grants that implement the recommended option are in `docs/contract-gaps/lms-phase-20-families-consent.md`.

## Gap

The LMS has two Roles: Student (birthright) and Tutor (explicit). Guardian name, email and phone are free-text strings on `lms-learner-profile` and `lms-enrolment`; there is no guardian identity, role or link. A family cannot see a child's classes, due work, marks, attendance or progress (LUAT-042).

## Options

| | What | Privacy and audit | Datamodel |
|---|---|---|---|
| **A** | A **Parent** Role (explicit, LMS-only). A guardian is their own IdamBox User, linked many-to-many to Students through a guardian link. Parents read only linked children's released records, through family reads with record scope by link. | Each parent signs in as themselves; every read is attributable (FAM-05). Siblings and two parents per child are both natural. | New `lms-guardian-link` type, a Parent Role, new family operations |
| B | Parents use the child's sign-in. | A parent's read is indistinguishable from the child's; consent and access history (FAM-04, FAM-05) can't name the guardian; siblings need several sign-ins; a parent would see draft work and act as the child. | None |
| C | Defer. | Unchanged | None. Phase 20's FAM-01/02 and success criteria 1, 2 and 6 are deferred; Phases 21, 24 and 25 lose their parent branches. |

## Recommendation: option A

As REPORT.md §7 recommends: option B breaks privacy and audit. Under A:

1. **Role.** `Parent`, application `lms`, `birthright: false`. D-26 is reversed for this Role only; the LMS Administrator Role stays with decision 2 and Phase 23.
2. **Birthright side effect.** Every active LMS user also holds the Student birthright (record `lms-role-birthright.md`). A Parent who is not enrolled in a class therefore holds Student grants with empty scope: every Student read returns their own (empty) records, and the Phase 18 navigation shows Student entries only to Student-eligible (enrolled) people. This fails closed and needs no birthright change. A Parent who is also an enrolled learner (an adult learner with a child) gets the union of both navigations, as the Tutor and Student union does today.
3. **Branch selection is by Role, not by "any explicit Role".** Today `lms-record-scope` takes the Tutor branch whenever an explicit LMS Role holds the operation. With a second explicit Role that would put a Parent in the Tutor branch. The policy changes so the Tutor branch requires the Tutor Role, a new Parent branch requires the Parent Role, and the Student branch stays on the birthright. Parent Functions are disjoint from Student and Tutor Functions, so no operation has two non-Student branches by accident. This is a shared policy change inside LMS code; CSRM's `csrm-authorization` is untouched.
4. **Link.** An ACTIVE guardian link (guardian IdamBox User, Student IdamBox User, relationship) admits the guardian to that child's family reads. Revoking the link ends access on the next request. A child can have several guardians; a guardian several children.
5. **Who links.** Approving a family enrolment (FAM-03) provisions or reuses the guardian's IdamBox User by the guardian email, assigns the Parent Role and creates the link. Centre staff can also link and revoke in Strapi admin (LMS-gated, the decision 2 option A pattern) until ADM-03 (Phase 23). Parents cannot link themselves to a child.
6. **What parents read.** Each linked child's sessions, due work with the child's own state, published marks and feedback (never `ai*`, never unpublished `tutor*` or `finalScore`, D-14), attendance without the Tutor note, and progress. Parents don't act as the child: no submission, attempt, practice or profile writes. Their one write is consent (decision 5).
7. **Cross-application rules (carry-in J4).** Parent is an LMS Role; CSRM tokens stay refused on LMS routes and LMS tokens on CSRM routes (D-06). A person who is a CSRM user and a Parent keeps each application's grants apart.

**Reversibility:** one-way for the datamodel (a new type and Role; removing them needs a data migration); the web surfaces are reversible.

## Operator decision

Operator decision: option A — vanbui — 2026-11-28 — items 1 to 7 approved as written, including item 5's reuse of an existing IdamBox User by guardian email and item 6's scope. D-26 is reversed for the Parent Role only.
