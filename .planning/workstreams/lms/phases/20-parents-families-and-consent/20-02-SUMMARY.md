# 20-02 Summary: contract, Parent Role, grants, Parent scope branch

Record items 4, 6 to 10 and 13 (`docs/contract-gaps/lms-phase-20-families-consent.md`, approved as written; decisions 1, 5 and 8 option A).

- `scripts/lms/phase20-contract.mjs`: nine rows (one public family enrolment, eight Parent operations), eight schemas, the optional `aiConsent` on `LmsWritingSubmissionTutorSafe`, the Parent Role and two Functions, activation only with the families approval line and the three decision lines; wired into `check-phase4-contract.mjs` (drift checks for Functions, FunctionAPIs, inventory, descriptors and the Parent Role; public row without grant).
- Spec paths and components, `LMS_SCHEMAS` and `LMS_INPUTS`, the bootstrap catalogue (3 Roles, 22 Functions, 64 FunctionAPIs; seed validation counts updated), served-operations inventory, both generated clients (additions only).
- `lms-record-scope`: branches bound to Roles (Tutor only from the Tutor Role, Parent only from the Parent Role, Student from the birthright); `parent` descriptor key; membership reads `childStudentIds` only for the Parent branch, per request; entity rule `linked-child`.

Deviation: `aiConsent` optional, not required (see `20-PROGRESS.md`).
