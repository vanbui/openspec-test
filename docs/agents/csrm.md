# CSRM guide

Rules for `apps/csrm`, `apps/backend/src/csrm` and `api/csrm-*`. The rules in `AGENTS.md` apply too.

## References

1. `docs/CSRM-PROJECT-BRIEF.md`
2. `docs/references/idambox-csrm-role-function-api-catalogue.json` for capability traceability
3. `docs/design/csrm-design-direction.md` for every UI value (BProton design system, `docs/adr/0001-adopt-bproton-design-system.md`)
4. `CONTEXT.md` for terms

## Rules

- Never hard-code BProton brand colours in feature components.
- Requestor is the birthright role; Security Analyst is explicit.
- Requestors must not access another requestor's restricted records.
- AI output is advisory. It cannot release an assessment.
- Preserve CSRM JDL terminology. Document contract or model gaps rather than inventing competing entities.
