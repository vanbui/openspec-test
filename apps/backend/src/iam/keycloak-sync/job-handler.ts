import type { Core } from "@strapi/strapi";
import { KeycloakAdminClient, KeycloakRevocationError } from "../../keycloak/admin-client";
import { readJobRunnerConfig } from "../../platform/jobs/config";
import { JOB_UID } from "../../platform/jobs/contracts";
import { createJobRegistry, defineJobHandler, keycloakJobEligible, type RegisteredJobHandler } from "../../platform/jobs/registry";
import { createJobTransitions } from "../../platform/jobs/transitions";
import { checkCoordination, withIdentityUserLock } from "../identity/user-lock";
import { readKeycloakSyncConfig, type KeycloakSyncConfig } from "./config";
import { parseDeactivationPayload } from "./outbox";

type RevocationClient = Pick<KeycloakAdminClient, "disableUser" | "endUserSessions">;
export type KeycloakHandlerDependencies = { client?: RevocationClient; random?: () => number; config?: KeycloakSyncConfig };

/** The identity deactivation handler, for composition with other applications' handlers in one registry. */
export function createIamJobHandler(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  dependencies: KeycloakHandlerDependencies = {}): RegisteredJobHandler {
  const config = dependencies.config ?? readKeycloakSyncConfig(environment);
  return defineJobHandler({ application: "iam", type: "keycloak-sync", payloadVersion: 1,
    attemptMs: config?.attemptMs ?? 30_000, schema: { parse: parseDeactivationPayload },
    eligible: () => dependencies.config ? true : keycloakJobEligible(environment),
    handle: async (payload, context) => {
      const currentConfig = dependencies.config ?? readKeycloakSyncConfig(environment);
      if (!currentConfig) throw new Error("IAM_JOB_INELIGIBLE");
      const { job, signal, deadline } = context;
      if (!job.leaseOwner || job.userDocumentId !== payload.userDocumentId) throw new Error("IAM_DATABASE_JOB_USER_MISMATCH");
      const authority = { id: job.id, generation: job.generation, leaseOwner: job.leaseOwner };
      const runnerConfig = readJobRunnerConfig(environment);
      const transitions = createJobTransitions(strapi, { random: dependencies.random });
      const check = () => { checkCoordination(signal); if (Date.now() >= deadline) throw new Error("IAM_WORKER_DEADLINE"); };
      // The generic runner has committed its claim. All identity decisions now lock user before job.
      await withIdentityUserLock(strapi, payload.userDocumentId, async (trx) => {
        check();
        const user = await strapi.documents("api::idambox-user.idambox-user").findOne({ documentId: payload.userDocumentId });
        const work = await strapi.documents(JOB_UID).findFirst({ filters: { id: job.id }, populate: { idamboxUser: true } });
        check();
        // Renewal checks fresh database time after the user lock wait and then holds the job lock.
        if ((await transitions.renew(authority, runnerConfig.leaseMs, trx)).status === "lost-authority") return;
        check();
        if (!work || work.userDocumentId !== payload.userDocumentId || work.idamboxUser?.documentId !== payload.userDocumentId
          || !user || user.accountStatus !== "inactive" || (user.externalSubject ?? null) !== payload.externalSubject
          || user.grantsGeneration !== payload.generation) {
          await transitions.cancel(authority, trx); return;
        }
        const storedPayload = parseDeactivationPayload(work.payload);
        if (storedPayload.userDocumentId !== payload.userDocumentId || storedPayload.externalSubject !== payload.externalSubject
          || storedPayload.generation !== payload.generation) throw new Error("IAM_DATABASE_JOB_PAYLOAD_INVALID");
        if (!payload.externalSubject) { await transitions.complete(authority, trx); return; }
        const client = dependencies.client ?? new KeycloakAdminClient(currentConfig.client);
        const options = { deadline: Math.min(deadline, Date.now() + currentConfig.attemptMs), signal };
        try {
          check();
          await client.disableUser(payload.externalSubject, options);
          check();
          await client.endUserSessions(payload.externalSubject, options);
          check();
          // Settle under the same user lock; a stale late caller cannot complete after reactivation.
          await transitions.complete(authority, trx);
        } catch (error) {
          check();
          await transitions.retry(authority, error instanceof KeycloakRevocationError ? error.code : "KEYCLOAK_UNAVAILABLE", trx);
        }
      }, { signal, timeoutMs: Math.max(1, Math.min(1000, Math.floor((runnerConfig.leaseMs - Math.min(runnerConfig.attemptMs, currentConfig.attemptMs)) / 16))) });
    },
  });
}

/** Register even when provisioning is off: persisted identity work must never become an unknown job type. */
export function createIamJobRegistry(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  dependencies: KeycloakHandlerDependencies = {}) {
  return createJobRegistry([createIamJobHandler(strapi, environment, dependencies)]);
}
