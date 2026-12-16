# Phase 1: Deletion candidates

Compiled 2026-12-16 at `79e94ee4b`, before any deletion.

- **Signal 1** for exports, types, files and dependencies is knip 6.56.0 with `knip.jsonc`.
- **Signal 2** is a whole-word `git grep` for the name over the whole repo, outside `.planning/`, `design-mock-up/` and the lockfile. Where the name occurs elsewhere, the occurrence was read.
- **Verification** of each batch is the compiler over the app and its tests, then the gates in the plan's SUMMARY.
- `SAFE` and `CAREFUL` items are decided by the evidence. `RISKY` items and screens need their owner (D-08); **an item with no recorded decision stays**.

## Decisions needed from the owners

Decided by vanbui on 2026-12-16: follow each recommendation, except that R-2 and R-3 stay, because Part B of the contract-gap record was rejected for now.

| # | App | Item | Label | Evidence | Recommendation | Owner | Decision |
|---|---|---|---|---|---|---|---|
| R-1 | lms | Screen `/tests/[testId]/analysis` | RISKY | No link or menu entry leads to it. It is a redirect to the result page for old links, and one E2E spec covers it. `route-registry.ts` and `return-to.ts` name it. | Remove with the v3.0 rebuild; old links may still exist | Van | Agreed: stays now, and goes with the v3.0 rebuild |
| R-2 | backend, contract | `GET /api/v1/lms/writing_homeworks/feed` | RISKY | Served and granted. No caller in either web app, `packages/`, `docker/`, `infra/`, scripts or E2E; only backend tests and the contract name it. | Remove under the record in plan 01-08 | Van, then the operator | Keep for now (Part B rejected) |
| R-3 | backend, contract | `GET /api/v1/lms/modules/{moduleId}` | RISKY | As R-2. The LMS reads the collection `GET /api/v1/lms/modules` only. | Remove under the record in plan 01-08 | Van, then the operator | Keep for now (Part B rejected) |
| R-4 | backend | Admin routes `GET` and `POST /lms/module-test-assignments` | RISKY | No Strapi admin page calls them since the page was retired. `lms-phase-21-admin-operations.md` keeps `admin::lms.test-assignment.manage` on purpose. | Keep until LMS v3.0 Phase 23 decides | Van | Agreed: keep until LMS v3.0 Phase 23 decides |
| R-5 | backend | `approveEnrolment`, `resendEnrolmentPasswordSetup` | RISKY | No production caller since Phase 21 moved approval to the portal. Backend tests use both, through the compiled files, as fixtures and as the subject of `lms-endpoints-approval.integration.test.ts`. | Remove once those fixtures use the portal's approval service | Van | Agreed: remove once the fixtures have moved. They have not, so both stay; see "Handed on" |
| R-6 | csrm | `AGENTS.md` toolkit: `pagination`, `scroll-area`, `tabs` in `src/components/ui/` and 23 unused parts of other primitives | CAREFUL | No importer. `AGENTS.md` says to use shadcn/ui before custom primitives. | Keep until the v3.0 rebuild chooses its primitives | Dylan | Agreed: keep until the v3.0 rebuild |
| R-7 | lms | `src/components/ui/select.tsx` | CAREFUL | As R-6; the LMS uses `native-select`. | As R-6 | Van | Agreed: keep until the v3.0 rebuild |

## Screens

All 43 CSRM pages and 60 LMS pages were checked against the brief's section 5.4: navigation, in-app links, links the backend makes, tests and docs, and requirements. Every screen has a live link or menu entry except R-1. Pages reached through a path helper (`classHref`, `personHref`, `childHref`) were confirmed at the helper's callers. The two Strapi admin pages, online tests and offline exams, are registered in `src/admin/app.tsx` and stay until LMS v3.0 Phase 23.

## Endpoints

The specification has 441 operations. The generated Strapi CRUD entries are documented but not served, as `served-operations.json` records. Of the served operations, the SCIM ones are midPoint's, and only R-2 and R-3 have no consumer.

## Schema elements

Each attribute of the 74 content types and 2 components was searched for, in camel and snake case, in the backend files that work with its type and then across the repo.

| # | Element | Evidence | Label | Decision |
|---|---|---|---|---|
| S-1 | `csrm-question.reviewComment` | No read or write. A seed file holds `null`, and tests send it only to prove it is refused. | RISKY | Remove: Part A approved by vanbui, 2026-12-16 |
| S-2 | `lms-homework-video.videoEmbedUrl` | No read or write in `src`. A test asserts that playback never uses embeds. In the JDL. | RISKY | Remove: Part A approved by vanbui, 2026-12-16 |
| S-3 | `lms-class-recording.videoEmbedUrl` | As S-2 | RISKY | Remove: Part A approved by vanbui, 2026-12-16 |
| S-4 | `csrm-control.sourceData` | Written by the seed and never served. It records which catalogue entry a control came from, and the reseed tests rely on it. | - | Keep: provenance |
| S-5 | `lms-campus.learnerProfiles`, `lms-session.attendances` | Inverse sides of relations in use. They have no column of their own, and guards and tests use them. | - | Keep |

No content type or component is unused.

## Files

| App | File | Label | Signal 2 | Decision |
|---|---|---|---|---|
| lms | `src/features/enrolment/enrolment-form.tsx` | SAFE | Only its own state module shares the name; `/enrol` renders the family form | Remove |
| lms | `src/features/enrolment/enrolment-state.ts` | SAFE | Used only by the form above and a test | Remove with that test's cases |
| lms | `eslint.config.mjs` | SAFE | ESLint is not a dependency and no script runs it; its comment says so | Remove |
| backend | `src/admin/app.example.tsx`, `src/admin/vite.config.example.ts` | SAFE | Strapi's generated examples, never loaded | Remove |
| backend | `src/api/csrm-question/operations.ts` | CAREFUL | Not imported. Checked against the route that serves the operation | Remove |
| backend | `src/lms/family/admin.ts` | - | An empty module left by the Phase 21 retirement. `scripts/lms/phase21-contract.mjs` reads it by path to prove that the old routes are gone, and backend tests run that check | Keep. First judged SAFE; the compile-time search missed the script |
| backend | `src/admin/lms/test-assignments/state.ts` | CAREFUL | Its page is gone; only its unit test imports it | Remove with that test |
| backend | `src/csrm/files/register-attachment-storage.ts` | CAREFUL | Boot uses `src/platform/files/` directly; only tests import this wrapper | Keep: three storage test files drive the shared storage code through it. Listed for Phase 4 |

## Dependencies

| App | Package | Signal 2 | Label | Decision |
|---|---|---|---|---|
| csrm | `@radix-ui/react-dialog` | No import; `radix-ui` provides the dialog | SAFE | Remove |
| csrm | `date-fns` | No import. `react-day-picker` brings its own | SAFE | Remove |
| csrm | `jose` | No import; `next-auth` brings its own | SAFE | Remove |
| backend | `@strapi/plugin-cloud` | No reference outside `package.json`. Strapi loads installed plugins by name, so boot and build are part of the check | CAREFUL | Remove |
| backend | `@strapi/plugin-users-permissions` | Configured in `config/plugins.ts` | - | Keep |
| csrm, lms | `tailwindcss`, `@idambox/design-tokens` | CSS `@import` | - | Keep |

## Root scripts

Judged by the four conditions of Part C1 in `docs/agents/test-suite-review-prompt.md`.

| Script | Runs today? | Run by | Still guarded by | Decision |
|---|---|---|---|---|
| `scripts/verify-csrm-request-workflow.mjs` | No: cannot find `@strapi/strapi` | Nothing | `request-workflow` and `request-lifecycle` backend tests | Remove |
| `scripts/lms/verify-phase3-contract-batch.mjs` and its test | No: refuses today's approved records | Nothing | - | Keep: fails condition 2. `verify-phase4-contract-batch.mjs`, which is live, lists both files as frozen. |
| `scripts/lms/verify-phase5-contract-batch.mjs`, `verify-phase5-evidence.mjs` and their tests | No: refuse today's tree | Nothing | As above, plus each app's `api:check` | Remove |
| `scripts/lms/run-phase9-gate.mjs` | Yes: its commands all exist | Nothing | - | Keep: fails condition 1. It is also the only runner that gives the backend suite its PostgreSQL gate. |
| `scripts/lms/verify-phase2-contract-batch.mjs`, `verify-phase2-evidence.mjs` and their tests | Yes | Nothing | - | Keep: still passes |
| `scripts/lms/verify-phase4-contract-batch.mjs` | Batch check refuses, but `check-phase4-contract.mjs` imports it | Backend tests | - | Keep |
| `overlay-onto-bproton-dev-csrm.sh`, `scripts/codex-usage.mjs`, `scripts/verify-core-model.mjs`, `scripts/claude-cloud-setup.sh` | Yes | People, by hand | - | Keep |

## Packages

knip reads a package's exports as entries, so each export was searched for by hand, and the exported names were checked with `--include-entry-exports`.

| Package | Item | Evidence | Decision |
|---|---|---|---|
| `web-auth` | Eight names re-exported by `src/index.ts` | No importer takes them from the package root | Remove |
| `design-tokens` | `bproton-brand.css` | No importer | Keep: `docs/design/csrm-design-direction.md` section 3 documents it as the opt-in layer for brand pages |
| `typescript-config` | `nextjs.json` | Neither app extends it; one script test reads it | Keep, and list for Phase 4: adopting it would remove the two apps' repeated settings |
| All others | Every export | Used by an app, a package or a script | Keep |

## Exports and types: lms

| File | Symbol | Kind | Label | Signal 2 | Decision |
|---|---|---|---|---|---|
| `e2e/harness.ts` | `default` | export | - | The E2E harness config export; checked by hand | See note |
| `e2e/route-inventory.ts` | `LMS_RUN_MODE_ENV` | export | SAFE | No other occurrence in the repo | Remove |
| `e2e/student-fixtures.ts` | `journeyEnabled` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/access/route-registry.ts` | `futureCapabilities` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/admin/enrolments/schema.ts` | `ApproveInput` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/admin/enrolments/schema.ts` | `RejectInput` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/admin/enrolments/schema.ts` | `ContactInput` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/admin/timetable/schema.ts` | `SessionRange` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/announcements/announcement-service.ts` | `announcementDate` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/classes/class-detail-view.tsx` | `ClassDetailSkeleton` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/classes/class-schedule.ts` | `weekdayNames` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/classes/classes-service.ts` | `studentOnlyMaterialNote` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/classes/classes-service.ts` | `studentOnlyHomeworkNote` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/family/family-schema.ts` | `yearLevels` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/marking/feedback-output-schema.ts` | `FeedbackCriteria` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/marking/marking-schema.ts` | `MarkingAmendInput` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/marking/marking-state.ts` | `markingPersistence` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/media/material-service.ts` | `materialAudience` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/media/pdf-viewer.tsx` | `PDFViewer` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/media/private-file-service.ts` | `PrivateFileInput` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/practice/practice-service.ts` | `getPracticePage` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/profile/profile-view.tsx` | `ProfileSkeleton` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/progress/progress-model.ts` | `dateText` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/shell/state-panel.tsx` | `FailureNotice` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/shell/state-panel.tsx` | `LiveMessage` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/shell/state-panel.tsx` | `StateAnnouncement` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/tests/test-service.ts` | `getAllTests` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/writing/editor-state.ts` | `submittedLabel` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/writing/writing-service.ts` | `homeworkDate` | export | SAFE | No other occurrence in the repo | Remove |

## Exports and types: csrm

| File | Symbol | Kind | Label | Signal 2 | Decision |
|---|---|---|---|---|---|
| `src/components/csrm/data-table.tsx` | `DataTableSkeletonColumn` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/components/csrm/status-badge.tsx` | `AssessmentStatus` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/components/csrm/status-badge.tsx` | `RequestStatus` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/components/shell/app-shell.tsx` | `PageHeaderProps` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/config/navigation/page-headings.ts` | `PageHeadingKey` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/acceptance/acceptance-domain.ts` | `approverNotEligible` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/acceptance/acceptance-domain.ts` | `approverOf` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/acceptance/acceptance-domain.ts` | `approvesCardLine` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/acceptance/acceptance-domain.ts` | `approvesCount` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/acceptance/acceptance-domain.ts` | `waitsOnName` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/acceptance/acceptance-domain.ts` | `APPROVER_CLEARED` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/acceptance/acceptance-domain.ts` | `NamedAnalystPart` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/acceptance/decision-record.tsx` | `decisionEntryLabel` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/access-review/access-review-schema.ts` | `RoleHolderRole` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/access-review/access-review-schema.ts` | `RoleHolderReviewNote` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/access-review/access-review-schema.ts` | `RoleHolderRoleSummary` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/access-review/change-log.tsx` | `ChangeLogLoading` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/administration/csv-import-schema.ts` | `CSV_MAX_RECORD_BYTES` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/administration/csv-import-schema.ts` | `getAdministrationCsvContract` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/administration/csv-import-schema.ts` | `CsvImportIssue` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/administration/csv-import-schema.ts` | `CsvImportChange` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/administration/csv-import-schema.ts` | `CsvImportCounts` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/administration/csv-import-schema.ts` | `CsvImportResultSummary` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/administration/csv-import-schema.ts` | `CsvClientPreview` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/administration/import-flow-rules.ts` | `IMPORT_FILE_HINT` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/ai-assistance/ai-assistance-schema.ts` | `AiRunContextSummary` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/ai-assistance/ai-generation-facts-schema.ts` | `ManualStartFact` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/ai-assistance/ai-generation-facts-schema.ts` | `AiGenerationFacts` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/alerts/alert-schema.ts` | `readAlertListUrlQuery` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/analyst-dashboard/analyst-dashboard-schema.ts` | `DashboardRiskRow` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-actions.ts` | `listControlImplementationsAction` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `releasedAssessmentListItem` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/assessments/assessment-schema.ts` | `RequestInStage` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `QueuePickUp` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/assessments/assessment-schema.ts` | `RiskControlSummary` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `ReleaseReadiness` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `AiSourceCitation` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `AssessmentAiProvenance` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `ControlImplementationControlSummary` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `RiskTypeApplicableControl` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/assessments/assessment-schema.ts` | `AssessmentActionResult` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/assessments/assessment-server-schema.ts` | `AnalystRiskRead` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/assessments/assessment-server-schema.ts` | `PublishedRiskScaleRead` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/assessments/released-assessment-report.ts` | `analystReportHref` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/assessments/released-assessment-report.ts` | `releasedAssessmentScopeSentence` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/assessments/released-assessment-report.ts` | `AssessmentReportModel` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/assessments/released-assessment-report.ts` | `ReleasedAssessmentActions` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/attachments/attachments-domain.ts` | `TRANSFER_FAILED` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/attachments/attachments-domain.ts` | `waitingRow` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/attachments/attachments-domain.ts` | `QueueAction` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/attachments/attachments-domain.ts` | `QueueStage` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/attachments/attachments-domain.ts` | `AttachmentAddFacts` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/attachments/attachments-schema.ts` | `RequestAttachmentAi` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/attachments/context-too-large-files.tsx` | `contextTooLargeFilesOf` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/configuration/configuration-domain.ts` | `COULD_NOT_BE_READ` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/configuration/configuration-index.tsx` | `ConfigurationIndexLoading` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/configuration/configuration-schema.ts` | `asSettingValue` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/contest-points/contest-domain.ts` | `contestRiskCounts` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/contest-points/contest-schema.ts` | `ContestTargetView` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/contest-points/contest-schema.ts` | `ContestSnapshot` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/contest-points/contest-schema.ts` | `ContestViewerActs` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/home/requestor-home-service.ts` | `RequestorHomeSection` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/lists/lists-domain.ts` | `renameEntry` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/questionnaires/questionnaire-schema.ts` | `AiGenerationFacts` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/reports/metrics-format.ts` | `OpenRequestStage` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/reports/report-detail.tsx` | `ReportBreadcrumb` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/reports/report-detail.tsx` | `ReportDetailLoading` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/reports/report-periods.ts` | `ScopedReportKey` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/reports/report-records-presentation.ts` | `drillDownLoadingLabel` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/reports/report-schema.ts` | `AiRunOperation` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/reports/report-schema.ts` | `SlowestItem` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/reports/report-schema.ts` | `RoundMeasure` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/reports/report-schema.ts` | `AgeingTable` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/reports/report-schema.ts` | `AiRunRecords` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/request-notes/notes-schema.ts` | `AddNoteInput` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/requests/request-form.tsx` | `RequestRelationships` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/requests/request-schema.ts` | `REVERT_REASON_MAX_LENGTH` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/responses/response-domain.ts` | `awaitingDecisionCaption` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/responses/response-domain.ts` | `EMPTY_RESPONSE_DRAFT` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/responses/response-domain.ts` | `ResponseStage` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/risk-curation/risk-curation-domain.ts` | `WORD_DIFF_MAX_LENGTH` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risk-curation/risk-curation-domain.ts` | `WordDiffSegment` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risk-table/risk-table-domain.ts` | `CellRef` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/risk-table/risk-table-schema.ts` | `riskCellConflictListSchema` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/risk-table/risk-table-schema.ts` | `riskCellErrorListSchema` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/risk-table/risk-table-schema.ts` | `RiskChangeField` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/risk-table/risk-table-schema.ts` | `SavedRisk` | type | SAFE | No other occurrence in the repo | Remove |
| `src/features/risk-table/risk-table-schema.ts` | `RiskCellReason` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/risk-table/risk-table-schema.ts` | `RiskCellConflict` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/risk-table/risk-table-schema.ts` | `RiskCellError` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/features/risks/risk-schema.ts` | `riskRegisterEffectivenessLabels` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `riskRegisterEffectivenessValues` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `riskRegisterImpactedSystemValues` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `riskRegisterMitigationStatusLabels` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `riskRegisterRatingFilterValues` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `riskRegisterTreatmentStatusFilterValues` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `riskTreatmentDueStateLabels` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `riskRatingRank` | export | SAFE | No other occurrence in the repo | Remove |
| `src/features/risks/risk-schema.ts` | `RiskRegisterStage` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/risks/risk-schema.ts` | `RiskTreatmentAction` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/features/saved-views/saved-views-schema.ts` | `SAVED_VIEWS_PER_OWNER` | export | SAFE | No other occurrence in the repo | Remove |
| `src/lib/auth/oidc-auth-options.ts` | `accessTokenNeedsRefresh` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |

## Exports and types: backend

| File | Symbol | Kind | Label | Signal 2 | Decision |
|---|---|---|---|---|---|
| `src/admin/lms/test-assignments/state.ts` | `isDocumentId` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/admin/lms/test-assignments/state.ts` | `formatDate` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/admin/lms/test-assignments/state.ts` | `AssignmentList` | type | SAFE | No other occurrence in the repo | Remove |
| `src/bootstrap/seed-lms-uat2-term.ts` | `UAT2_PREFIX` | export | SAFE | No other occurrence in the repo | Remove |
| `src/csrm/ai/proposal-job-registry.ts` | `ProposalJobRegistry` | type | SAFE | No other occurrence in the repo | Remove |
| `src/csrm/ai/residual-reassessment/residual-reassessment-providers.ts` | `setDeterministicResidualReassessmentHold` | export | - | Tests or tools load it by compiled path | Keep |
| `src/csrm/ai/risk-proposals/deterministic-risk-proposal-provider.ts` | `setDeterministicRiskProposalHold` | export | - | Tests or tools load it by compiled path | Keep |
| `src/csrm/ai/risk-proposals/risk-proposal-provider.ts` | `RISK_REWRITE_TASK` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/ai/risk-proposals/risk-proposal-provider.ts` | `RISK_SUGGESTIONS_TASK` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/ai/risk-proposals/risk-proposal-workflow.ts` | `settledRiskProposalJob` | export | - | Tests or tools load it by compiled path | Keep |
| `src/csrm/files/attachment-config.ts` | `isWithinDirectory` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/files/attachment-config.ts` | `ATTACHMENT_DEFAULT_S3_REGION` | export | SAFE | No other occurrence in the repo | Remove |
| `src/csrm/files/private-local-provider.ts` | `PRIVATE_URL_PREFIX` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/files/private-local-provider.ts` | `PrivateLocalFile` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/files/private-local-provider.ts` | `PrivateLocalProvider` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/files/register-attachment-storage.ts` | `ATTACHMENT_S3_ROOT_PATH` | export | SAFE | No other occurrence in the repo | Remove |
| `src/csrm/files/register-attachment-storage.ts` | `ATTACHMENT_S3_SIGNED_URL_SECONDS` | export | SAFE | No other occurrence in the repo | Remove |
| `src/csrm/files/send-stored-file.ts` | `contentDispositionFor` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/generation/manual-start.ts` | `MANUAL_START_REASONS` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/generation/manual-start.ts` | `MANUAL_START_UNAVAILABLE_BECAUSE` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/generation/manual-start.ts` | `isManualStartReason` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/reminders/reminder-rules.ts` | `EventNotificationKind` | type | SAFE | No other occurrence in the repo | Remove |
| `src/csrm/risk-table/risk-table-view.ts` | `RiskTableFilterKind` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/release-baseline-overlay.ts` | `ReleaseTrackedRiskField` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/release-baseline-overlay.ts` | `ReleaseTrackedControlField` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/release-baseline.ts` | `loadReleaseBaselineOfRisk` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/treatment/release-baseline.ts` | `loadReleaseBaselines` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/treatment/release-baseline.ts` | `overlayReleaseBaselines` | export | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/treatment/release-baseline.ts` | `ReleaseTrackedControlField` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/treatment/release-baseline.ts` | `ReleaseTrackedRiskField` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `src/csrm/treatment/treatment-acts.ts` | `setTreatmentProgress` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/treatment-acts.ts` | `addProgressNote` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/treatment-acts.ts` | `completeTreatment` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/treatment-acts.ts` | `reopenTreatment` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/treatment-acts.ts` | `changeTreatment` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/csrm/treatment/treatment-facts.ts` | `DerivedTreatmentStatus` | type | SAFE | No other occurrence in the repo | Remove |
| `src/iam/identity/identity-service.ts` | `createFromSource` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/iam/identity/identity-service.ts` | `patchFromSource` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/iam/identity/identity-service.ts` | `readForSource` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/iam/identity/identity-service.ts` | `listForSource` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/iam/identity/identity-service.ts` | `replaceFromSource` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/iam/identity/identity-service.ts` | `deactivateFromSource` | export | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/iam/keycloak-sync/worker.ts` | `workerShutdownMs` | export | - | Tests or tools load it by compiled path | Keep |
| `src/lms/ai/authoring-config.ts` | `DocxConfig` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/authoring/types.ts` | `TestListResponse` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/docx/types.ts` | `DocxEnrichmentInput` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/docx/types.ts` | `DocxEnrichmentResult` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/enrolment/approve.ts` | `setEnrolmentProvisionerForTests` | export | - | Tests or tools load it by compiled path | Keep |
| `src/lms/enrolment/approve.ts` | `approveEnrolment` | export | - | Tests or tools load it by compiled path | Keep |
| `src/lms/enrolment/password-setup.ts` | `resendEnrolmentPasswordSetup` | export | - | Tests or tools load it by compiled path | Keep |
| `src/lms/media/vimeo-upload.ts` | `VimeoUploadClient` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/omr/recognize.ts` | `OmrTransport` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/omr/types.ts` | `isBlockingReviewFlag` | export | SAFE | No other occurrence in the repo | Remove |
| `src/lms/omr/types.ts` | `RecognitionEvent` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/omr/types.ts` | `PdfSource` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/omr/types.ts` | `VlmRecognizer` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/omr/types.ts` | `CvRecognizer` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/writing/feedback-context.ts` | `StoredFeedbackContext` | type | SAFE | No other occurrence in the repo | Remove |
| `src/lms/writing/feedback-schemas.ts` | `FeedbackCriteria` | type | SAFE | Other occurrences are separate declarations with the same name, or text; none imports this one | Remove |
| `src/platform/files/storage-port.ts` | `PrivateStorageErrorCode` | type | SAFE | Re-export only: every user imports the name from where it is declared | Remove |
| `tests/helpers/iam-live-scim-gate.ts` | `createLiveScimRuntime` | export | - | Tests or tools load it by compiled path | Keep |
| `tests/helpers/insight-fixtures.ts` | `setInsightRequestStatus` | export | SAFE | No other occurrence in the repo | Remove |

## Tests

| Removed | What protects the behaviour now |
|---|---|
| LMS `feedback-evaluation`, `feedback-output-schema` and `feedback-prompt-contract` tests (129 cases) | Backend `lms-writing-feedback-eval`, `-schema` and `-prompts` unit tests, over the same corpus |
| LMS `enrolment-service.test.ts`: three cases on the old form's state | `family.test.ts`, "family enrolment form state", for the form that replaced it, with two cases added so that nothing the old ones checked is lost. The service cases stay, and now drive the family submission |
| Backend `lms-assignments-admin-state.unit.test.ts` | Nothing: its only subject was the state module of a page that no longer exists |
| CSRM: the raw-fetch assertions in `suggestion-field.test.tsx` and `leadership-view.test.tsx` | `contract-operation-chain.test.ts`, which checks every module of the web source |
| `verify-phase5-contract-batch.test.mjs`, `verify-phase5-evidence.test.mjs` | Nothing: they tested two retired scripts |

Changed rather than removed:

- `lms-transport-identity.unit.test.ts` reads its route list from `tests/fixtures/keycloak-route-files.json`, not from a plan file in `.planning/`.
- `control-titles.unit.test.ts` built a list of missing PSPF titles and never checked it. It now asserts that the list is empty, and passes.
- Two CSRM tests and the backend's `attachment-config.unit.test.ts` import names from the module that declares them. They had read them through a module object, which neither knip nor the compiler follows, so running the suites is what found them.

A search for test bodies repeated word for word found none worth merging. The only repeats between files are the two apps' `performance-metrics` tests, whose subject is itself duplicated (Phase 4). Tests with the same title sit in different `describe` blocks and check different things.

## Outcome

- **Live after all:** `src/lms/family/admin.ts` (above), and eight backend functions that tests or the midPoint end-to-end script load by compiled path. Those now carry an `@public` tag that says so.
- **Orphaned by the removals and removed too:** 8 more CSRM names, then 2 more; 8 more backend types.
- **Also removed:** unused imports and locals, which knip does not report: 5 in the LMS, 29 in CSRM and 34 in the backend.
- **Unused variable, live call:** `application` in `seed-core-data.ts`, two people in `lms-endpoint-runtime.ts` and `riskNumber` in `risk-proposal-decisions`. Their values are never read. The first three calls create records, so all four stay.
- **`pnpm unused`** reports nothing in files, exports, types or dependencies. Two kinds stay as warnings: 7 unlisted dependencies, which are Strapi's and Playwright's own packages resolved through their parents, and 8 duplicate exports, which are aliases for Phase 4.

## Handed on

| Item | To | When |
|---|---|---|
| R-1, R-7 | lms | The v3.0 rebuild |
| R-2, R-3 | lms | If v3.0 finds no use for either read |
| R-4 | lms | v3.0 Phase 23 |
| R-5 | lms | When four test files use the portal's approval service: `lms-endpoints-approval`, `lms-family-enrolment`, `lms-admin-upgrade` and the password-resend cases. About 20 of their cases check identity creation, rollback and the approval guards through the old functions, so moving them is a piece of work of its own. `consumeEnrolmentApprovalWrite`, `isEnrolmentApprovalWrite` and `approvalRelationWrite` exist only for the old function and can go with it. |
| R-6 | csrm | The v3.0 rebuild |
| Intermittent test `apps/csrm/e2e/request-attachments.spec.ts:887`, mobile (`01-METRICS.md`) | csrm | Next work on attachments |
| Intermittent test `apps/lms/e2e/video-playback.spec.ts:29`, homework video (`01-METRICS.md`) | lms | Next work on video playback |
| `docker/showcase/verify.mjs` looks for "My Classes"; the menu says "My classes" | lms | Before the next use of `verify`; one word |
| `clamav/clamav:stable` has no ARM build, so the local stack needs `docker pull --platform linux/amd64` first on an ARM Mac | iam | Next work on `docker/` |

## For Phase 2 (security review)

Cleanup writes findings down and does not fix them.

- `apps/backend/src/policies/csrm-authorization.ts` held `isCanonicalPickerPaginationQuery`, a strict check on `page` and `pageSize` that was never called in this repository's history. It is removed, so behaviour is unchanged. Phase 2 should confirm that the picker reads are meant to rely on the service's own query validation.
