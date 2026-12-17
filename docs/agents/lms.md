# LMS guide

Rules for `apps/lms`, `apps/backend/src/lms` and `api/lms-*`. The rules in `AGENTS.md` apply too.

## References

1. `.planning/workstreams/lms/PROJECT.md` and `docs/migration/lms/MIGRATION-BRIEF.md`
2. `docs/adr/0009-swappable-design-tokens.md`, `0010-lms-identity-on-idambox-user-and-keycloak.md` and `0012-lms-stays-light-only.md`
3. `docs/context/lms.md` for terms

## Rules

- Student is the birthright role. Tutor, Parent and LMS Administrator are explicit.
- A Student sees only their own classes and work. A Parent sees only released records of linked children.
- Publishing is the only release of a mark, and only a Tutor publishes. AI feedback is a draft for the Tutor.
- Every screen works in both themes, `edbright` and `bproton`, light only.
- A change to the LMS API starts with an approved record in `docs/contract-gaps/`. Then change `docs/references/specification.json`, run `pnpm --filter @idambox/backend lms-contract:write`, and update `scripts/contract/lms-register.json` (`docs/adr/0016-lms-contract-from-the-specification.md`). Never edit `contract.generated.json`.
- Every request goes to a versioned `/api/v1/` path through the server-only client.
