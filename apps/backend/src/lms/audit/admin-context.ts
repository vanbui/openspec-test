import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { admittedFunctionApiGrants, type GateState } from "../../platform/function-api-gate";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { LmsDomainError } from "../model/rules";
import { isWithinTransaction } from "../../platform/database-transaction";

export type AdminActor = Readonly<{ kind: "idambox"; documentId: string; operation: string }>;
const actors = new WeakMap<AdminActor, Core.Strapi>();
const USER = "api::idambox-user.idambox-user";

/** Capture only the private policy admission; a request body cannot construct an actor. */
export function admittedAdminActor(host: Core.Strapi, state: GateState, operation: string): AdminActor {
  const decision = lmsScopeDecision(state);
  const grants = admittedFunctionApiGrants(state, "lms", operation);
  const identity = state.idamboxUser as { documentId?: string } | undefined;
  if (!identity?.documentId || decision?.operation !== operation || !decision.branches.includes("admin") || !grants
    || grants.registeredSourceService) throw new LmsDomainError("LMS_ADMIN_CONTEXT_REQUIRED", "Administrative admission is required.");
  const actor: AdminActor = Object.freeze({ kind: "idambox", documentId: identity.documentId, operation });
  actors.set(actor, host);
  return actor;
}

export async function requireAdminActor(host: Core.Strapi, actor: AdminActor): Promise<{ id: number; documentId: string; email: string }> {
  if (actors.get(actor) !== host || actor.kind !== "idambox") throw new LmsDomainError("LMS_ADMIN_CONTEXT_REQUIRED", "Administrative admission is required.");
  const stored = await host.db.query(USER).findOne({ where: { documentId: actor.documentId, accountStatus: "active" } });
  if (!stored) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The administrative actor is unavailable.");
  return stored as { id: number; documentId: string; email: string };
}

/** Services call this with stored parties after locking, before issuing a write capability. */
export function assertNoSelfAdministration(actor: { documentId: string; email?: string }, parties: {
  personDocumentIds?: readonly (string | null | undefined)[]; applicantEmail?: string | null;
}): void {
  if (parties.personDocumentIds?.includes(actor.documentId)
    || (actor.email && parties.applicantEmail && actor.email.trim().toLowerCase() === parties.applicantEmail.trim().toLowerCase())) {
    throw Object.assign(new LmsDomainError("SELF_ADMINISTRATION_REFUSED", "An administrator cannot administer their own person."), { status: 409, details: { code: "SELF_ADMINISTRATION_REFUSED" }, expose: true });
  }
}

type Intent = { host: Core.Strapi; trx: Knex.Transaction; actor: AdminActor; operation: string;
  targetType: string; targetDocumentId: string; data: object; active: boolean; consumed: boolean };
const intents = new AsyncLocalStorage<Intent>();

/** Internal exact-data capability. It grants one event append, never arbitrary domain writes. */
export async function withAdminEvent<T>(host: Core.Strapi, actor: AdminActor, target: { type: string; documentId: string }, data: object,
  append: () => Promise<T>): Promise<T> {
  await requireAdminActor(host, actor);
  if (!host.db.inTransaction()) throw new LmsDomainError("LMS_ADMIN_CONTEXT_REQUIRED", "An administrative transaction is required.");
  const cap: Intent = { host, trx: (await host.db.transaction()).get(), actor, operation: actor.operation,
    targetType: target.type, targetDocumentId: target.documentId, data, active: true, consumed: false };
  try {
    return await intents.run(cap, append);
  } finally { cap.active = false; }
}

export async function consumeAdminEvent(host: Core.Strapi, data: object, targetType: string | null, targetDocumentId: string | null, actorId: string | null): Promise<void> {
  const cap = intents.getStore();
  if (!cap || !cap.active || cap.consumed || cap.host !== host || cap.data !== data || cap.targetType !== targetType
    || cap.targetDocumentId !== targetDocumentId || cap.actor.documentId !== actorId || cap.operation !== cap.actor.operation
    || !await isWithinTransaction(host, cap.trx)) {
    throw new LmsDomainError("LMS_ADMIN_CONTEXT_REQUIRED", "A transaction-bound event capability is required.");
  }
  await requireAdminActor(host, cap.actor);
  cap.consumed = true;
}

export const ADMIN_TARGETS: Readonly<Record<string, string>> = Object.freeze({
  enrolment: "api::lms-enrolment.lms-enrolment", class: "api::lms-class.lms-class", session: "api::lms-session.lms-session",
  "import-preview": "api::lms-import-preview.lms-import-preview", export: "api::lms-class.lms-class",
  "learner-profile": "api::lms-learner-profile.lms-learner-profile", "guardian-link": "api::lms-guardian-link.lms-guardian-link",
  placement: "api::lms-online-test-assignment.lms-online-test-assignment", person: USER,
});
