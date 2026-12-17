import type { Core } from '@strapi/strapi';
import { registerKeycloakAuthStrategy } from './keycloak/auth-strategy';
import { registerScimRoutes } from './iam/scim/routes';
import { isAdministrationBoot } from './platform/boot-mode';
import { seedCsrmData } from './bootstrap/seed-csrm-data';
import { seedIamData } from './bootstrap/seed-iam-data';
import { disableUsersPermissionsRegistration } from './bootstrap/disable-users-permissions-registration';
import { seedCoreData } from './bootstrap/seed-core-data';
import { seedLmsData } from './bootstrap/seed-lms-data';
import { seedLmsReferenceData } from './bootstrap/seed-lms-reference-data';
import { seedLmsDevelopmentData } from './bootstrap/seed-lms-development-data';
import { seedLmsUatScenario } from './bootstrap/seed-lms-uat-writing';
import { logSeedPlan } from './bootstrap/seed-plan';
import { reconcileDevelopmentPublicPermissions } from './bootstrap/reconcile-development-public-permissions';
import { seedQuestionnaireWorkflow } from './bootstrap/seed-questionnaire-workflow';
import { seedAssessmentWorkflow } from './bootstrap/seed-assessment-workflow';
import { seedAssessmentNavigationLifecycle } from './bootstrap/seed-assessment-navigation-lifecycle';
import { seedRiskRegisterWorkflow } from './bootstrap/seed-risk-register-workflow';
import { seedTreatmentReminders } from './bootstrap/seed-treatment-reminders';
import { seedAnalystInsights } from './bootstrap/seed-analyst-insights';
import { seedManagementMetrics } from './bootstrap/seed-management-metrics';
import { seedRequestLists } from './bootstrap/seed-request-lists';
import { seedRequestAttachmentStates } from './bootstrap/seed-request-attachment-states';
import { seedDevelopmentApiToken } from './bootstrap/seed-development-api-token';
import { readCsrmReminderSettings, startCsrmReminders, type CsrmReminderSettings } from './csrm/reminders/reminder-schedule';
import { csrmEmailBootWarning } from './csrm/email/email-config';
import { emailSender } from './csrm/email/email-sender';
import { isApplicationEnabled } from './platform/application-config';
import { APPLICATION_SLUGS } from './platform/application-slugs';
import { developmentIdentityEnabled } from './platform/development-identity-enabled';

/* Phase 20 (20-14; D-26; F-B13): the reminder settings register() reads, kept for bootstrap(). */
const reminderSettings = new WeakMap<object, CsrmReminderSettings>();
import { assertCsrmAiConfiguration } from './csrm/ai-config-validation';
import { assertAttachmentConfiguration } from './csrm/files/attachment-config';
import { registerPrivateStorage } from './platform/files/register-storage';
import { createPrivateLocalProvider } from './platform/files/private-local-provider';
import { reconcileInterruptedAiRuns, scheduleDeferredAiRunReconciliation, type DeferredAiRunReconciliation } from './csrm/ai/ai-run-record';
import { startAttachmentRescans, stopAttachmentRescans } from './api/csrm-request-attachment/services/request-attachments';
import { startTreatmentEvidenceRescans, stopTreatmentEvidenceRescans } from './api/csrm-treatment-evidence/services/treatment-evidence';
import { registerIdamboxUserProvisioning } from './keycloak/register-idambox-user-provisioning';
import { readKeycloakTokenVerificationConfig } from './keycloak/token-verification-config';
import { ensureIdentityDatabaseInvariants } from './iam/identity/database-invariants';
import { ensureJobDatabaseInvariants } from './platform/jobs/database-invariants';
import { migrateApplicationSlugs } from './bootstrap/migrate-application-slugs';
import { backfillGrantsGeneration, migrateApplicationRoles } from './bootstrap/migrate-application-roles';
import { ensureRoleDatabaseInvariants } from './platform/register-role-invariants';
import { registerGrantInvalidation } from './platform/register-grant-invalidation';
import { registerLmsModel } from './lms/register';
import { ensureLmsDatabaseInvariants } from './lms/model/database-invariants';
import { ensureLmsIndexes } from './bootstrap/ensure-lms-indexes';
import { registerIdentityWrites } from './iam/identity/register-identity-writes';
import { readKeycloakSyncConfig } from './iam/keycloak-sync/config';
import { createIamJobHandler } from './iam/keycloak-sync/job-handler';
import { createWritingFeedbackHandler } from './lms/writing/feedback-handler';
import { createVideoDeleteHandler, createVideoUploadHandler, registerVideoUploadTrigger } from './lms/media/video-upload';
import { composeProductionJobs } from './platform/jobs/production-registry';
import { startJobLane, startJobWorker, stopJobWorker } from './platform/jobs/lifecycle';
import { CSRM_AI_JOB_LANE } from './csrm/ai/ai-jobs';
import { aiProviderCallLimit } from './csrm/ai/data-policy';
import { createRiskProposalJobHandler } from './csrm/ai/risk-proposals/risk-proposal-workflow';
import { createAssessmentDraftJobHandler } from './api/csrm-assessment/services/assessment-workflow';
import { createQuestionnaireGenerationJobHandler } from './api/csrm-questionnaire/services/questionnaire-generation-workflow';
import { createQuestionnaireProposalJobHandler } from './api/csrm-questionnaire/services/questionnaire-proposals-workflow';
import { startPasswordSetupDispatcher, stopPasswordSetupDispatcher } from './iam/password-setup/dispatcher';
import { loadConfigurationStore } from './api/csrm-configuration-setting/services/configuration-settings';
import { registerRoleChangeRecording } from './csrm/configuration/register-role-change-recording';
import { registerReferenceChangeRecording } from './csrm/configuration/register-reference-change-recording';
import { runWithChangeSource } from './csrm/configuration/change-source';
import { assertApplicationRoutePolicies, collectApiRoutes, readApplicationEnablement } from './platform/application-config';
import { registerEnrolmentDatabaseGuard } from './lms/model/people';
import { backfillLmsEnrolments } from './lms/enrolment/backfill';
import { readPasswordSetupLifespanHours } from './lms/enrolment/password-setup';
import { startLmsExamLinkActions, registerLmsExamLinkRoutes } from './lms/admin/exam-links';
import { examPublicUrlWarning, readExamConfig } from './lms/exam/config';
import { startLmsAdminExtensionActions, registerLmsAdminExtensionRoutes } from './lms/admin/extensions';
import { startLmsRetention, stopLmsRetention } from './lms/family/retention';
import { startImportPreviewCleanup, stopImportPreviewCleanup } from './lms/admin/imports/cleanup';

// The deferred AI run sweep each booted instance scheduled, stopped when that instance is destroyed (WR-01).
const deferredAiRunReconciliations = new WeakMap<object, DeferredAiRunReconciliation>();

export default {
  register({ strapi }: { strapi: Core.Strapi }) {
    registerKeycloakAuthStrategy(strapi);
    // P1-16, P1-17: a malformed IDAMBOX_APP_<APP>_ENABLED or an unknown route application stops the boot. Flags gate
    // behaviour only; every content type stays registered whatever they say (D-02).
    for (const warning of readApplicationEnablement().warnings) strapi.log.warn(warning);
    assertApplicationRoutePolicies(collectApiRoutes((strapi as unknown as { apis?: Parameters<typeof collectApiRoutes>[0] }).apis));
    assertCsrmAiConfiguration(strapi);
    // Phase 20 (D-26; F-B13): an invalid CSRM_REMINDER_SCHEDULE stops a CSRM boot early; lms or iam alone read none.
    reminderSettings.set(strapi, readCsrmReminderSettings(process.env, {
      developmentIdentity: developmentIdentityEnabled(),
      csrmEnabled: isApplicationEnabled(APPLICATION_SLUGS.CSRM),
      appRoot: strapi.dirs.app.root,
    }));
    // 20-15 (RC2-B1): a CSRM boot whose reminder email cannot leave says so once, naming settings and never a value.
    const reminderEmail = reminderSettings.get(strapi)?.email;
    const reminderEmailWarning = reminderEmail ? csrmEmailBootWarning(process.env, reminderEmail) : null;
    if (reminderEmailWarning !== null) strapi.log.warn(reminderEmailWarning);
    // D-15: development defaults to local private storage and the development scanner; elsewhere unset settings turn
    // attachments off, and an invalid or incomplete setting, or the development scanner outside development, stops the boot.
    assertAttachmentConfiguration(strapi);
    // D-06: attachment bytes, and the Media Library's, are kept privately through the upload plugin's provider.
    registerPrivateStorage(strapi, process.env, createPrivateLocalProvider);
    registerIdentityWrites(strapi);
    // ADR 0007: committed catalogue and user writes invalidate this instance's grant cache.
    registerGrantInvalidation(strapi);
    registerLmsModel(strapi);
    // Quick task 261119-cxl (D-01): inside the LMS rules middleware, a new video file sets PENDING and enqueues the
    // Vimeo upload in the save's transaction; the save itself makes no Vimeo request.
    registerVideoUploadTrigger(strapi);
    if (readApplicationEnablement().enabled.lms) {
      readPasswordSetupLifespanHours();
      readExamConfig();
      const publicUrlWarning = examPublicUrlWarning();
      if (publicUrlWarning) strapi.log.warn(publicUrlWarning);
    }
    startLmsExamLinkActions(strapi);
    startLmsAdminExtensionActions(strapi);
    // Inert unless IDAMBOX_KEYCLOAK_PROVISIONING=true; incomplete Keycloak config stops the boot.
    registerIdamboxUserProvisioning(strapi);
    // Phase 22 (22-11; D-08; ruling 19): always on and registered last, so it is the innermost document middleware, inside
    // registerIdentityWrites' transaction: every change to who holds a CSRM role writes its change row in that transaction.
    registerRoleChangeRecording(strapi);
    // Phase 22 (22-11; the pilot's ruling P22-E1 item 7): reference data edited in the Strapi admin panel is recorded with
    // its operator, as the Admin's operations record theirs; it acts on admin-panel sessions only, so nothing is recorded twice.
    registerReferenceChangeRecording(strapi);
    readKeycloakSyncConfig();
    // Inert unless IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true; incomplete config stops the boot (docs/adr/0004).
    const tokenVerification = readKeycloakTokenVerificationConfig();
    if (tokenVerification) {
      strapi.log.info(`Keycloak access-token verification is enabled for issuer ${tokenVerification.issuer}; the development identity header is ignored.`);
    }
  },

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    registerEnrolmentDatabaseGuard(strapi);
    await registerLmsExamLinkRoutes(strapi);
    await registerLmsAdminExtensionRoutes(strapi);
    registerScimRoutes(strapi);
    await ensureJobDatabaseInvariants(strapi);
    await ensureIdentityDatabaseInvariants(strapi);
    // Record 8: legacy Application slugs become csrm, iam and lms in place, IAM first, before seeds, workers and
    // routes, in every boot mode. A collision, duplicate or mixed mapping refuses the boot without writing.
    await migrateApplicationSlugs(strapi);
    // Records 1-5: the slug, birthright-key and Role-owner unique indexes and key consistency, then Role ownership
    // (Requestor last, as the csrm birthright), then grantsGeneration NULL -> 0. Every boot mode, seeds on or off.
    await ensureRoleDatabaseInvariants(strapi);
    await migrateApplicationRoles(strapi);
    await backfillGrantsGeneration(strapi);
    await ensureLmsDatabaseInvariants(strapi);
    await backfillLmsEnrolments(strapi);
    // PostgreSQL-only optional query indexes; no SQL on SQLite, every boot mode (D-24, record 03-15).
    await ensureLmsIndexes(strapi);
    // D-37: unconditional, before any seed, so no boot leaves registration open.
    await disableUsersPermissionsRegistration(strapi);
    // Administration commands keep the invariants above and skip seeds, fixtures and workers (boot-mode.ts).
    if (isAdministrationBoot()) return;
    // Phase 22 (22-05; D-10): the Admin's committed settings, loaded once into the in-memory store before any worker,
    // reconciliation or seed reads configuration; a stored value no rule checks stops the boot. Nothing is written here.
    await loadConfigurationStore(strapi);
    startPasswordSetupDispatcher(strapi);
    // D-20 and WR-01: runs a previous process left `running` are marked interrupted once they are past the AI request
    // bound, now and once more when the bound has passed since this boot. A younger run may be live in another
    // process; proving otherwise needs the shared job store (R-08-36).
    await reconcileInterruptedAiRuns(strapi);
    deferredAiRunReconciliations.set(strapi, scheduleDeferredAiRunReconciliation(strapi));
    logSeedPlan(strapi);
    // Phase 22 (22-11; D-08, D-26): every role change a seed makes is recorded with the system source `seed`.
    await runWithChangeSource("seed", async () => {
      await seedCoreData(strapi);
      await seedCsrmData(strapi);
      await seedIamData(strapi);
      // Phase 14 (WR-605): the request files no browser journey can reach (waiting, blocked, and on a released request),
      // seeded first among Jane's fixtures so its requests are her least recently updated and displace none of theirs.
      await seedRequestAttachmentStates(strapi);
      // The Phase 7 fixture runs before the other development fixtures Jane owns,
      // so its requests are her least recently updated and never displace theirs
      // from her default list, which sorts by last update.
      await seedAnalystInsights(strapi);
      await seedQuestionnaireWorkflow(strapi);
      await seedAssessmentWorkflow(strapi);
      await seedAssessmentNavigationLifecycle(strapi);
      await seedRiskRegisterWorkflow(strapi);
      // Phase 20 (20-14; SC5): the time-relative reminder fixtures, reconciled to today before the start-up reminder run.
      await seedTreatmentReminders(strapi);
      // Phase 21 (21-18; D-08, D-28): the time-relative management metrics fixture, after the earlier CSRM fixtures; its
      // requests take an updatedAt older than every other fixture of Jane's, so they displace none of theirs.
      await seedManagementMetrics(strapi);
      // Phase 22 (22-10; D-19; ruling 8): the request lists every development and browser request names, create-only and
      // without a change row, after every CSRM fixture and before the LMS seeds.
      await seedRequestLists(strapi);
      // LMS seeds run after every CSRM and IAM seed and fixture, so CSRM fixture ordering is unchanged (record 03-11).
      await seedLmsData(strapi);
      await seedLmsReferenceData(strapi);
      await seedLmsDevelopmentData(strapi);
      // Opt-in Phase 7 UAT scenario (IDAMBOX_SEED_LMS_UAT=true); test boots leave it off.
      // The CSRM fixtures above load with the development identity or IDAMBOX_SEED_CSRM_UAT=true (seed-plan.ts).
      await seedLmsUatScenario(strapi);
      await reconcileDevelopmentPublicPermissions(strapi);
      await seedDevelopmentApiToken(strapi);
    });
    // Phase 20 (D-26; ruling 7): the start-up reminder run, then the daily job, only where CSRM is enabled; never fails boot.
    // The run is loaded here, at its first use, so its imports never change the order the CSRM modules load in at start
    // (a cycle through the notification service read a request-status constant before it was defined).
    const reminders = await import('./csrm/reminders/reminder-run');
    await startCsrmReminders(strapi, reminderSettings.get(strapi) ?? null, new Date(), {
      startup: (current, now) => reminders.runStartupReminders(current, now),
      // 20-review BT-15: the daily run settles as the start-up run does, with one error line on a failure.
      daily: (current) => reminders.runDailyReminders(current, new Date()),
    });
    // lms-phase-20-families-consent item 11: record-opened events older than 24 months go, once now and then daily.
    startLmsRetention(strapi);
    startImportPreviewCleanup(strapi);
    // Register IAM and LMS writing feedback even in off mode, but start one worker only when either is eligible.
    // Writing eligibility never depends on provisioning, and an ineligible writing handler never disables identity
    // work. With neither eligible there is no worker; with one, the runner defers the other's ineligible work without
    // charging an attempt.
    const jobs = composeProductionJobs(strapi, [createIamJobHandler(strapi), createWritingFeedbackHandler(strapi),
      createVideoUploadHandler(strapi), createVideoDeleteHandler(strapi), createQuestionnaireGenerationJobHandler(strapi),
      createQuestionnaireProposalJobHandler(strapi), createAssessmentDraftJobHandler(strapi), createRiskProposalJobHandler(strapi)]);
    if (jobs.eligible) startJobWorker(strapi, process.env, { registry: jobs.registry });
    // CSRM's AI jobs run on their own workers, as many as the AI provider calls allowed at once, so a long call holds up
    // neither identity work nor LMS feedback.
    if (jobs.laneEligible(CSRM_AI_JOB_LANE)) startJobLane(strapi, CSRM_AI_JOB_LANE, aiProviderCallLimit(), process.env, { registry: jobs.registry });
    // D-13: every start re-scans every quarantined attachment once, then on the backoff. It runs after the boot rather
    // than holding it up, so a scanner that is down never delays a start; destroy() stops it. WR-102: nothing it does
    // can end the process, so a failure is one error line and the files wait for the next start.
    void startAttachmentRescans(strapi).catch(() => {
      strapi.log.error("csrm.attachment_rescan: the start of the attachment re-scans failed; each quarantined attachment is re-scanned at the next start.");
    });
    // Phase 20 (D-18; F-W4): the evidence holder's own re-scans, beside the attachments', on the same generic scheduler.
    void startTreatmentEvidenceRescans(strapi as never).catch(() => {
      strapi.log.error("csrm.evidence_rescan: the start of the evidence re-scans failed; each quarantined evidence file is re-scanned at the next start.");
    });
  },

  async destroy({ strapi }: { strapi: Core.Strapi }) {
    await stopImportPreviewCleanup(strapi);
    await stopPasswordSetupDispatcher(strapi);
    await stopJobWorker(strapi);
    await deferredAiRunReconciliations.get(strapi)?.stop();
    deferredAiRunReconciliations.delete(strapi);
    // D-13, Pitfall 11: no re-scan timer, and no re-scan in flight, outlives this instance.
    await stopAttachmentRescans(strapi);
    await stopTreatmentEvidenceRescans(strapi as never);
    stopLmsRetention(strapi);
    // 20-15 (D-27; Pitfall 8): no reminder email send outlives this instance.
    await emailSender(strapi)?.drain();
  },
};
