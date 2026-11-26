# IdamBox Cyber Risk Manager

## User Guide

> Detailed production-release draft. Items marked `[TBD]` require confirmation
> of product behaviour, screenshots, links, or support information.

## 1. About CSRM

CSRM manages cyber security risk assessments. A Requestor provides business and
technical context, completes a context-aware Questionnaire, and receives a Risk
Assessment after a Security Analyst has reviewed and released it.

The workflow is:

1. A Requestor creates and submits an Assessment Request.
2. A Security Analyst reviews the request and requests more information when
   necessary.
3. CSRM generates a Questionnaire from the request context.
4. The Requestor completes and submits the Questionnaire.
5. AI assistance may generate an initial Risk Assessment draft.
6. A Security Analyst reviews and edits the draft, Risks, and Controls.
7. The Security Analyst releases the completed assessment.
8. The authorised Requestor views the released assessment as read-only.

AI output is reviewable assistance only. It cannot release an assessment or
replace the Security Analyst's judgement.

### 1.1 Audience and responsibilities

- **Requestors** create requests, provide context, complete Questionnaires, and
  view released assessments.
- **Security Analysts** review requests and Questionnaires, manage assessments,
  Risks, and Controls, and release assessments.
- **Administrators and support staff** use the reference and troubleshooting
  sections. Library, import, report, and alert operations are restricted to a
  human Security Analyst where the API contract says so.

### 1.2 Access and responsibility

CSRM uses Keycloak for authentication. Strapi is the production API boundary
and enforces role, function, API-operation, and record-level authorisation.
Navigation visibility does not itself grant access to records.

Users can access only records they are authorised to access. Requestors work
with their own requests, Questionnaires, and released assessments. The API
does not disclose an unreleased assessment to a Requestor. Security Analysts
can access records permitted by their assigned role and scope.

## 2. Getting started

### 2.1 Sign in

1. Open the CSRM application URL `[TBD]`.
2. Select the sign-in action.
3. Complete authentication through Keycloak.
4. Return to CSRM and confirm that the expected dashboard is displayed.

If sign-in fails, check that your account is active and that you are using the
correct environment. The final sign-in recovery process and support contact are
`[TBD]`.

### 2.2 Navigate the application

The application provides:

- A role-relevant dashboard with work requiring attention.
- Navigation for requests, Questionnaires, assessments, Risks, and
  administration features available to the current role.
- Page headers containing the current title and relevant actions.
- Search, filters, sorting, pagination, and status indicators where applicable.
- Detail pages containing grouped information and record actions.
- A mobile navigation drawer on narrow screens.

If a menu item or action is not visible, that may reflect role or record scope.
It does not establish whether the underlying operation is authorised.

### 2.3 Status and terminology

#### Request statuses

The domain model defines these request statuses:

- **Draft** — the request is being prepared and has not been submitted.
- **Submitted** — the Requestor submitted the request for review.
- **Questionnaire in Progress** — the request has reached its Questionnaire
  stage.
- **Risk Assessment Drafted** — an initial assessment draft exists.
- **Under Review** — the assessment is being reviewed.
- **Approved** — the request has reached the approved request state.
- **Closed** — the request is no longer active.

The available workflow action advances the submitted request into its
Questionnaire stage. The exact button label may vary by UI state.

#### Assessment statuses

The domain model stores **Draft**, **In Review**, **Approved**, and **Closed**
for a Risk Assessment. In the user interface, an assessment whose stored
status is `approved` is presented as **Released**. Released means that a
Security Analyst has made the assessment available to the Requestor and the
Requestor's view is read-only.

Request `Approved` and assessment `approved` are statuses on related workflow
records. They are not interchangeable labels for one field.

#### Core terms

- A **Risk Type** is reusable classification or reference data.
- A **Risk** is a contextual risk recorded for a particular assessment.
- A **Control** is a reusable catalogue definition, including framework or
  reference information.
- A **Control Implementation** records how a Control is applied to a Risk or
  assessment. The UI may call this a **Mitigation Control**; the exact display
  relationship is `[TBD]`.
- An **Information System** is a system being assessed or related to an
  assessment.
- An **Information Asset** is information or data relevant to the assessment.

## 3. Requestor guide

### 3.1 Requestor dashboard

Use the dashboard to find requests requiring action, Questionnaires requiring
completion, recently submitted requests, recently released assessments, and
important notifications. Open an item to go directly to its record.

### 3.2 Create an Assessment Request

Use a new Assessment Request to provide the context needed for assessment and
Questionnaire generation.

1. Open **New Request**.
2. Enter a clear title and description.
3. Select the assessment type.
4. Enter business purpose, division, business unit, and criticality where
   available.
5. Identify Information Systems, Information Assets, owners, users, and
   relevant internal or external parties.
6. Describe hosting, exposure, access, integrations, data flows, and other
   security-relevant context requested by the form.
7. Record third-party involvement and regulatory requirements where relevant.
8. Resolve required-field validation messages.
9. Select **Save Draft** to continue later, or submit when complete.

Use structured domain fields where they are provided; do not replace them with
free text merely for convenience.

### 3.3 Save, edit, and submit a request

To continue a draft, open **My Requests**, search or filter for the request,
open its details, select **Edit**, update the information, and save again.

Before submitting, check the scope, business purpose, systems, assets, owners,
and relevant parties. Resolve validation errors, review the confirmation, and
select **Submit**. Confirm that the request status becomes **Submitted**.

After submission, editing may be restricted by workflow state. If a Security
Analyst requests additional information, follow the reason shown on the record,
update the request, and resubmit it.

### 3.4 Complete a Questionnaire

Questionnaires are generated from Assessment Request context. Questions may
vary according to the system, assets, classification, exposure, hosting,
access model, integrations, and relevant risks.

1. Open **My Questionnaires** and select a Questionnaire.
2. Read the instructions and section guidance.
3. Answer each question using its requested answer type.
4. Follow conditional questions that appear after an answer.
5. Review unanswered questions and validation messages.
6. Select **Save Draft** if you need to return later.
7. Select **Submit** and confirm the submission when complete.

Supported answer types may include text, long text, Boolean, single select,
multi-select, date, and file upload. Available types and validation rules are
controlled by the Questionnaire definition.

### 3.5 View a released Risk Assessment

After release, an authorised Requestor can open the assessment from **My Risk
Assessments**. The read-only view may include the summary and scope, overall
rating and rationale, contextual Risks, inherent and residual ratings,
Mitigation Controls, treatment information, owners, dates, and recommendations.

The Requestor cannot modify a released assessment. Print and export behaviour
is `[TBD]`.

## 4. Security Analyst guide

### 4.1 Security Analyst dashboard

Use the dashboard to prioritise requests, Questionnaires, and assessments
awaiting review; high and critical Risks; overdue mitigation activities; and
recent activity or alerts.

### 4.2 Review an Assessment Request

1. Open **Requests** and filter for submitted or assigned requests.
2. Open a request and review its scope and context.
3. Check business purpose, systems, assets, classification, owners, exposure,
   access model, integrations, and third parties.
4. Identify missing, inconsistent, or unclear information.
5. Request additional information or revert the request when needed.
6. Advance the request toward Questionnaire generation when ready. The exact
   action label and transition are `[TBD]`.

Keep review comments specific: explain what is missing and what the Requestor
needs to provide.

### 4.3 Review a Questionnaire and responses

1. Open **Questionnaires** and select a Questionnaire associated with the
   request.
2. Review generated sections and questions.
3. Review each submitted response for completeness and relevance.
4. Add review comments where clarification is needed.
5. Request additional information when a response is insufficient.
6. Confirm that the Questionnaire is ready for assessment drafting.

Questionnaire records use **Not Started**, **Draft**, and **Submitted** states.
The analyst workflow can release a Questionnaire to its Requestor, return a
submitted or released Questionnaire to review, or return an eligible submitted
answer batch to draft.

### 4.4 Generate and review a Risk Assessment

AI assistance may generate an initial assessment draft from request and
Questionnaire context.

1. Open the relevant Questionnaire or assessment workflow.
2. Trigger or inspect the assessment draft action available to the Analyst.
3. Review the generated summary, rationale, recommendations, and Risks.
4. Treat every AI-generated value as a proposal requiring human review.
5. Correct, remove, or add content as appropriate.
6. Record analyst notes, review dates, and required metadata.

AI generation may vary by configuration and assessment state. AI cannot release
the assessment; a human Security Analyst must complete the review and release.

### 4.5 Manage Risks in an assessment

A contextual Risk is a specific risk identified for an assessment, not a
reusable Risk Type. Review or record as applicable:

- Issue and risk statements.
- Category, subcategory, cause, and potential impact.
- Data classification.
- Inherent likelihood, consequence, rating, and rationale.
- Residual likelihood, consequence, rating, and rationale.
- Control effectiveness and risk velocity.
- Risk owner, treatment owner, and target dates.
- Treatment action and treatment status.
- Exemption, escalation, communication, closure, and review information.

To update a Risk, open it from the assessment or Risk Register, verify that the
statement describes the specific context, update ratings and treatment, assign
owners and dates where required, and save the changes.

### 4.6 Manage Controls and Control Implementations

Use the Control Library to select reusable Controls. Use a Control
Implementation to record the assessment-specific use of a Control against a
Risk. The UI may label the implementation a Mitigation Control; this is `[TBD]`.

For a Control Implementation, review or record status, effectiveness, evidence,
implementation due date, implemented date, and review date.

To associate a Control:

1. Open the Risk or assessment.
2. Select the mitigation-control action.
3. Choose an existing Control from the Control Library.
4. Record implementation status, effectiveness, evidence, and dates.
5. Save and review the resulting treatment position.

### 4.7 Release an assessment

Before release, confirm that the scope and summary are accurate; Risks have
clear statements, ratings, owners, and treatment information; Controls and
Control Implementations are linked correctly; dates are present where required;
recommendations are suitable for the Requestor; and AI-generated content has
been reviewed by a human Analyst.

Select **Release** only when the assessment is complete. Release makes it
available to the authorised Requestor as read-only. The assigned Security
Analyst releases and closes the request as part of the final workflow. The
assessment's own stored `closed` status is not used for this release path.

## 5. Risk Register

The Risk Register provides an organisation-level working view of contextual
Risks. It complements the Risks shown inside one assessment.

### 5.1 Find a Risk

1. Open **Risk Register**.
2. Search by Risk number, statement, owner, or related record.
3. Filter by status, rating, residual rating, owner, treatment owner, due date,
   assessment, system, asset, or Control status.
4. Sort and paginate results.
5. Open **Risk Details** for the complete record.

Use the assessment view for full assessment context and the Risk Register for
comparison and prioritisation across assessments.

### 5.2 Maintain treatment information

Open a Risk, review its treatment action and plan, update treatment status,
dates, and linked Control Implementations, then save. Treatment statuses are
**Not Started**, **In Progress**, **Overdue**, and **Complete**. Risk Register
operations are human Security Analyst work within the analyst's authorised
scope.

## 6. Administration libraries

These libraries hold reusable reference and inventory records. Their write and
import operations are intended for authorised human Security Analysts; the
final administration-role wording is `[TBD]`.

### 6.1 Risk Types

Risk Types are reusable risk classifications or reference definitions, distinct
from contextual Risks. Open **Risk Types**, search or filter records, open a
record to review its name and description, then create or edit it when
authorised.

### 6.2 Control Library

Controls are reusable catalogue records. They may include a control number,
name, description, type, framework, framework version, reference, and source.
Open **Control Library**, search by number, name, framework, or reference, then
create or edit a reusable definition when authorised.

### 6.3 Information Systems

Information System records may include system type, environment, deployment
model, business criticality, internet exposure, external access, hosting
location, and lifecycle state. Open **Information Systems**, search or filter,
review the record, and create or edit it when authorised.

### 6.4 Information Assets

Information Asset records may include location, type, classification,
confidentiality, integrity, availability, and sensitive-data indicators. Open
**Information Assets**, review a record, and create or edit it when authorised.

## 7. CSV imports

CSV import supports Risk Types, Controls, Information Systems, and Information
Assets for human Security Analysts. Imports accept UTF-8 CSV or supported XLSX
files, up to 5 MB and 5,000 rows.

### 7.1 Prepare an import

Select the correct record type, use the required columns or supplied template,
check required values, dates, enum values, and identifiers, remove accidental
duplicates, and confirm that the file is UTF-8 CSV or supported XLSX within the
5 MB and 5,000-row limits.

### 7.2 Validate and preview

1. Open the relevant administration library.
2. Select **Import CSV** and choose the file.
3. Review header and row-level validation results.
4. Correct rejected values and re-upload if needed.
5. Review duplicate and ambiguous matches before confirming.

Browser parsing does not replace server-side authorisation or validation.

### 7.3 Confirm and review results

Confirm the preview only after reviewing affected rows. Submit the import and
review rows marked **Create**, **Update**, **Unchanged**, **Rejected**, or
**Ambiguous**. Correct rejected or ambiguous rows in the source file and repeat
the import when needed. The preview or result record used to produce an error
report is retained for five minutes.

## 8. Reports and alerts

### 8.1 Reports

Open **Reports**, select a report, set filters and a date range where supported,
run or refresh it, and review the results. The configured report set includes
risk exposure, treatment performance, assessment throughput, and control
effectiveness. Human Security Analysts can export report tables as CSV or XLSX
where the report supports export.

### 8.2 Alerts

Open **Alerts** to review derived conditions requiring attention. Review
urgency, related record, governing date, and recommended action. Alerts are
computed from current Risk Register and review-scope data rather than stored
as acknowledged records; no persistent acknowledgement action is defined.

## 9. Troubleshooting and support

### 9.1 A record is not visible

Confirm the account, role-based area, required record state, record scope, and
active filters. Navigation visibility is not a substitute for authorisation.

### 9.2 A form cannot be submitted

Review required fields, validation messages, dates, selections, and unanswered
Questionnaire questions. Save a draft before leaving. Record the page, record
number, time, and validation message for support if the problem continues.

### 9.3 A CSV row is rejected

Compare the row with the template and check the column name, required value,
data type, enum value, and duplicate key. Correct the source file and upload it
again.

### 9.4 Session or sign-in problems

Retry sign-in, confirm the environment, and check whether the session expired.
Do not share passwords, tokens, or confidential assessment data with support.
Support channels, service hours, and product-version instructions are `[TBD]`.

## 10. Reference

### 10.1 Status reference

| Area | Values |
| --- | --- |
| Request | Draft, Submitted, Questionnaire in Progress, Risk Assessment Drafted, Under Review, Approved, Closed |
| Assessment | Draft, In Review, Released, Closed |
| Treatment | Not Started, In Progress, Overdue, Complete |
| Control status | Existing, Planned, Implemented, Retired |
| Control effectiveness | Effective, Partially Effective, Ineffective, Not Assessed |

The stored assessment value `approved` is displayed as **Released**. Request
status **Approved** remains a request-status value. A released request can be
closed by the assigned Security Analyst; a closed request's assessment remains
released.

### 10.2 Rating and classification reference

- Business criticality: Low, Moderate, High, Critical.
- Data classification: Public, Internal, Restricted, Critical Infrastructure
  Sensitive.
- System environment: Production or Non-Production.
- Deployment model: On-Prem, Cloud, or SaaS.
- System lifecycle state: New, Changed, Existing, or Decommissioning.
- Risk velocity: Low, Moderate, High, or Very High.
- Treatment action: Accept or Treat.

Likelihood, consequence, rating, and control-effectiveness vocabularies are
configured according to CSRM product rules `[TBD]`.

### 10.3 Glossary

- **Assessment Request:** A Requestor's structured submission describing what
  needs to be assessed.
- **Questionnaire:** A generated set of questions used to collect evidence and
  context.
- **Risk Assessment:** The assessment reviewed and released by a Security
  Analyst.
- **Risk Type:** Reusable risk classification or reference data.
- **Risk:** A contextual risk identified for a particular assessment.
- **Control:** A reusable definition in the Control Library.
- **Control Implementation:** The assessment-specific application of a Control
  against a Risk.
- **Mitigation Control:** The UI term for a Control Implementation if confirmed
  by the product team `[TBD]`.
- **Requestor:** The person who creates a request and supplies responses.
- **Security Analyst:** The human role responsible for review, risk and control
  management, and assessment release.

### 10.4 Product decisions to confirm

- Production URL, browser support, and sign-in recovery steps.
- Requestor visibility boundary and ownership rules.
- Questionnaire review and transition statuses.
- Exact action for advancing a request toward Questionnaire generation.
- Whether Mitigation Control is a synonym for Control Implementation in every
  UI surface.
- Final wording for Security Analyst versus administrator permissions.
- Support contacts and service hours.
- Screenshots and final UI labels.

### 10.5 Change history

| Version | Date | Summary | Author |
| --- | --- | --- | --- |
| 0.2 | 2026-10-23 | Expanded production guide draft with task instructions, domain reference, troubleshooting, CSV imports, and open product decisions | CSRM team |
| 0.1 | 2026-10-02 | Initial production-release guide structure based on project references | CSRM team |
