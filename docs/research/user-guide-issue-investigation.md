# CSRM user-guide issue investigation

**Status:** production-release documentation draft / review record

**Date updated:** 30 October 2026

**Related work:** GitHub issue #12 (Create a user guide for the CSRM application)

## Purpose

This note records the research, drafting, automated review, and reader-testing work used to create the CSRM user guide. It is evidence for the documentation issue; the guide itself is maintained separately at [`docs/user-guide-skeleton.md`](../user-guide-skeleton.md) on the `docs/user-guide-skeleton` branch.

## Findings summary

- The guide is structured as a production-release guide for Requestors, Security Analysts, administrators, and support staff.
- The workflow is intentionally split between Requestor data submission and Security Analyst governance, review, risk/control management, and release.
- CSRM terminology follows the JDL, API specification, and role/function catalogue rather than inventing competing entities.
- The guide distinguishes reference-library concepts from operational instances: Risk Type versus Risk, and Control versus Control Implementation/Mitigation Control.
- The guide distinguishes the stored request status `Approved` from the user-facing assessment label `Released`.
- AI-generated content is documented as advisory assistance only; human review and release remain mandatory.
- UI labels, screenshots, deployment links, support details, and a few relationship details remain explicitly marked for product confirmation.

## Sources inspected

The guide was grounded in the project’s authoritative references:

- [`docs/CSRM-PROJECT-BRIEF.md`](../CSRM-PROJECT-BRIEF.md)
- [`docs/references/specification.json`](../references/specification.json)
- [`docs/references/idambox-datamodel.jdl`](../references/idambox-datamodel.jdl)
- [`docs/references/idambox-csrm-role-function-api-catalogue.json`](../references/idambox-csrm-role-function-api-catalogue.json)
- [`docs/design/csrm-design-direction.md`](../design/csrm-design-direction.md)
- [`CONTEXT.md`](../../CONTEXT.md)
- [`AGENTS.md`](../../AGENTS.md)

The API specification was used for operations, statuses, role restrictions, Requestor visibility, questionnaire states, import limits, reports, and alerts. The JDL and domain context were used for CSRM terms and relationships. The project brief and design direction were used for audience, product intent, and UI wording boundaries.

## Drafting process

### Initial structure

An initial skeleton was created on the dedicated `docs/user-guide-skeleton` branch. It established sections for:

- CSRM overview and workflow;
- audiences, roles, and access;
- terminology and statuses;
- Requestor workflow;
- Security Analyst workflow;
- risks, controls, assessments, reports, administration, troubleshooting, and glossary.

### Refinement

The draft was refined to:

- describe the intended production release rather than speculative implementation details;
- preserve CSRM/JDL terminology;
- clarify Requestor versus Security Analyst responsibilities;
- explain authorization as a server-enforced boundary;
- distinguish `Released` from stored/request status `Approved`;
- describe Risk Type, Risk, Control, and Control Implementation accurately;
- document AI as reviewable assistance that cannot release an assessment;
- retain only genuine `[TBD]` items instead of guessing about UI behavior.

### Reader testing

The reader-testing pass used a fresh-reader perspective and checked whether an unfamiliar user could answer questions such as:

- What can a Requestor do?
- What can a Security Analyst do?
- What is the difference between a Risk Type and a Risk?
- What is the difference between a Control and a Control Implementation?
- What does Released mean?
- Can AI release an assessment?
- Which records can a Requestor see?
- What information still needs confirmation from the product team?

Ambiguities identified during this pass were resolved by adding definitions, role boundaries, status explanations, workflow sequencing, and explicit open-item markers.

## Evidence in Git history

The documentation work is represented by these commits on `docs/user-guide-skeleton`:

| Commit | Evidence |
|---|---|
| `6df69e7e` | Initial CSRM user-guide skeleton and coauthoring-skill installation |
| `f792df42` | Expanded the skeleton into a detailed CSRM user-guide draft |
| `2321b560` | Refined terminology, statuses, workflow wording, and remaining TBD items |

The guide branch was rebased onto the then-current project mainline during the work. The branch history and the guide file are the source of truth for the exact draft state.

## Automated checks

The following checks were used during drafting:

- searched the guide for status and domain terms to identify inconsistent usage;
- searched for remaining `[TBD]` and `[REVIEW]` markers;
- reviewed the guide against the API specification, JDL, role/function catalogue, and project context;
- ran `git diff --check` to detect whitespace errors;
- checked that speculative details were removed rather than presented as facts.

The guide is documentation, so these checks confirm consistency and traceability; they do not replace product-owner validation of the live UI.

## Important decisions recorded in the guide

### Audience and role separation

The guide describes Requestors as supplying business and technical context, completing questionnaires, and viewing released assessments. Security Analysts are described as reviewing requests and questionnaires, managing risks and controls, reviewing AI proposals, and releasing assessments.

### Status terminology

The guide explains that the assessment model stores `approved`, while the product-facing wording is **Released**. Request status **Approved** remains a related request-status value. This avoids treating the two statuses as interchangeable.

### AI governance

The guide states that AI output is advisory, reviewable, and subject to human analyst review. AI cannot independently accept, release, or close an assessment.

### Access control

The guide documents that Requestors see only their authorized records and released assessments. Navigation visibility is not treated as authorization; the API and server-side rules are the security boundary.

## Remaining manual confirmations

The following items intentionally remain open because repository evidence alone cannot confirm them:

- production application URL;
- sign-in recovery and support process;
- exact UI labels for some transitions and actions;
- exact UI relationship between Control Implementation and any Mitigation Control label;
- Requestor print/export behavior;
- final administrator/support permission wording;
- support channels, service hours, and product-version instructions;
- exact rating vocabulary presentation;
- final screenshots and visual UI labels.

These are not known defects in the guide. They are handoff items for the product team or developers who own the live environment.

## Confidentiality and handling

The research used project files, local application exploration, the local guide draft, and repository test/specification evidence. No credentials, tokens, or private production data are included in this note. Screenshots and environment-specific URLs should be added only after confirming that they are suitable for the repository.

## Conclusion

The guide has a coherent production-oriented structure and is understandable to a reader who is unfamiliar with CSRM, provided the reader knows whether they are a Requestor or Security Analyst. The remaining work is primarily validation of live UI wording, screenshots, links, support details, and any product decisions not represented in the repository contracts.
