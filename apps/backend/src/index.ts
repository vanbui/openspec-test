import type { Core } from '@strapi/strapi';
import { registerKeycloakAuthStrategy } from './platform/keycloak-auth-strategy';
import { registerScimRoutes } from './iam/scim/routes';
import { isAdministrationBoot } from './bootstrap/boot-mode';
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
import { seedAnalystInsights } from './bootstrap/seed-analyst-insights';
import { seedRequestAttachmentStates } from './bootstrap/seed-request-attachment-states';
import { seedDevelopmentApiToken } from './bootstrap/seed-development-api-token';
import { assertCsrmAiConfiguration } from './csrm/ai-config-validation';
import { assertAttachmentConfiguration } from './csrm/files/attachment-config';
import { registerPrivateStorage } from './platform/files/register-storage';
import { createPrivateLocalProvider } from './platform/files/private-local-provider';
import { reconcileInterruptedAiRuns, scheduleDeferredAiRunReconciliation, type DeferredAiRunReconciliation } from './api/csrm-ai-run/services/ai-run-record';
import { startAttachmentRescans, stopAttachmentRescans } from './api/csrm-request-attachment/services/request-attachments';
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
import { startJobWorker, stopJobWorker } from './platform/jobs/lifecycle';
import { startPasswordSetupDispatcher, stopPasswordSetupDispatcher } from './iam/password-setup/dispatcher';
import { assertApplicationRoutePolicies, collectApiRoutes, readApplicationEnablement } from './platform/application-config';
import { startLmsEnrolmentApprovalAction, registerLmsEnrolmentApprovalRoute } from './lms/enrolment/admin-routes';
import { registerEnrolmentDatabaseGuard } from './lms/model/people';
import { startLmsExamLinkActions, registerLmsExamLinkRoutes } from './lms/admin/exam-links';
import { examPublicUrlWarning, readExamConfig } from './lms/exam/config';
import { startLmsAdminExtensionActions, registerLmsAdminExtensionRoutes } from './lms/admin/extensions';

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
    // Before any bootstrap: the admin bootstrap removes stored grants for actions it does not know yet.
    startLmsEnrolmentApprovalAction(strapi);
    if (readApplicationEnablement().enabled.lms) {
      readExamConfig();
      const publicUrlWarning = examPublicUrlWarning();
      if (publicUrlWarning) strapi.log.warn(publicUrlWarning);
    }
    startLmsExamLinkActions(strapi);
    startLmsAdminExtensionActions(strapi);
    // Inert unless IDAMBOX_KEYCLOAK_PROVISIONING=true; incomplete Keycloak config stops the boot.
    registerIdamboxUserProvisioning(strapi);
    readKeycloakSyncConfig();
    // Inert unless IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true; incomplete config stops the boot (docs/adr/0004).
    const tokenVerification = readKeycloakTokenVerificationConfig();
    if (tokenVerification) {
      strapi.log.info(`Keycloak access-token verification is enabled for issuer ${tokenVerification.issuer}; the development identity header is ignored.`);
    }
  },

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    registerEnrolmentDatabaseGuard(strapi);
    await registerLmsEnrolmentApprovalRoute(strapi);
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
    // PostgreSQL-only optional query indexes; no SQL on SQLite, every boot mode (D-24, record 03-15).
    await ensureLmsIndexes(strapi);
    // D-37: unconditional, before any seed, so no boot leaves registration open.
    await disableUsersPermissionsRegistration(strapi);
    // Administration commands keep the invariants above and skip seeds, fixtures and workers (boot-mode.ts).
    if (isAdministrationBoot()) return;
    startPasswordSetupDispatcher(strapi);
    // D-20 and WR-01: runs a previous process left `running` are marked interrupted once they are past the AI request
    // bound, now and once more when the bound has passed since this boot. A younger run may be live in another
    // process; proving otherwise needs the shared job store (R-08-36).
    await reconcileInterruptedAiRuns(strapi);
    deferredAiRunReconciliations.set(strapi, scheduleDeferredAiRunReconciliation(strapi));
    logSeedPlan(strapi);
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
    // LMS seeds run after every CSRM and IAM seed and fixture, so CSRM fixture ordering is unchanged (record 03-11).
    await seedLmsData(strapi);
    await seedLmsReferenceData(strapi);
    await seedLmsDevelopmentData(strapi);
    // Opt-in Phase 7 UAT scenario (IDAMBOX_SEED_LMS_UAT=true); test boots leave it off.
    // The CSRM fixtures above load with the development identity or IDAMBOX_SEED_CSRM_UAT=true (seed-plan.ts).
    await seedLmsUatScenario(strapi);
    await reconcileDevelopmentPublicPermissions(strapi);
    await seedDevelopmentApiToken(strapi);
    // Register IAM and LMS writing feedback even in off mode, but start one worker only when either is eligible.
    // Writing eligibility never depends on provisioning, and an ineligible writing handler never disables identity
    // work. With neither eligible there is no worker; with one, the runner defers the other's ineligible work without
    // charging an attempt.
    const jobs = composeProductionJobs(strapi, [createIamJobHandler(strapi), createWritingFeedbackHandler(strapi),
      createVideoUploadHandler(strapi), createVideoDeleteHandler(strapi)]);
    if (jobs.eligible) startJobWorker(strapi, process.env, { registry: jobs.registry });
    // D-13: every start re-scans every quarantined attachment once, then on the backoff. It runs after the boot rather
    // than holding it up, so a scanner that is down never delays a start; destroy() stops it. WR-102: nothing it does
    // can end the process, so a failure is one error line and the files wait for the next start.
    void startAttachmentRescans(strapi).catch(() => {
      strapi.log.error("csrm.attachment_rescan: the start of the attachment re-scans failed; each quarantined attachment is re-scanned at the next start.");
    });
  },

  async destroy({ strapi }: { strapi: Core.Strapi }) {
    await stopPasswordSetupDispatcher(strapi);
    await stopJobWorker(strapi);
    await deferredAiRunReconciliations.get(strapi)?.stop();
    deferredAiRunReconciliations.delete(strapi);
    // D-13, Pitfall 11: no re-scan timer, and no re-scan in flight, outlives this instance.
    await stopAttachmentRescans(strapi);
  },
};
