import type { Core } from "@strapi/strapi";
import { KeycloakAdminClient, KeycloakRevocationError } from "../../keycloak/admin-client";
import { readKeycloakProvisioningConfig } from "../../keycloak/config";
import { readExamConfig } from "../exam/config";

/**
 * lms-enrolment-approval-amendment-1, section 2: after an approval commits, Keycloak emails the learner a link to set
 * their password (execute-actions-email, UPDATE_PASSWORD). The approval never depends on the email.
 */
export const LMS_PASSWORD_SETUP_CLIENT_ID = "idambox-lms";
export const PASSWORD_SETUP_TIMEOUT_MS = 5000;
export const PASSWORD_SETUP_WINDOW_MS = 60_000;
export type PasswordSetupOutcome = "sent" | "failed" | "not-configured";
export type PasswordSetupTarget = Readonly<{ enrolmentDocumentId: string; userDocumentId: string; externalSubject: string | null | undefined }>;

/** Hours a password-setup link stays valid. Unset is 72; any other value outside 1..168 stops the boot, by name only. */
export function readPasswordSetupLifespanHours(environment: Readonly<Record<string, string | undefined>> = process.env): number {
  const raw = environment.LMS_PASSWORD_SETUP_LIFESPAN_HOURS;
  if (raw === undefined) return 72;
  if (!/^[1-9]\d*$/.test(raw) || Number(raw) > 168) throw new Error("LMS_PASSWORD_SETUP_LIFESPAN_HOURS must be an integer from 1 to 168.");
  return Number(raw);
}

// Send attempts per enrolment in this process (the record adds no stored field): a restart starts a new window.
const attempts = new Map<string, number>();
let clock: () => number = () => Date.now();
/** Test seam only. */
export function setPasswordSetupClockForTests(next: (() => number) | null): void {
  if (process.env.NODE_ENV !== "test") throw new Error("Password setup clock override is test-only.");
  clock = next ?? (() => Date.now());
  attempts.clear();
}
function prune(now: number) { for (const [key, at] of attempts) if (now - at >= PASSWORD_SETUP_WINDOW_MS) attempts.delete(key); }
/** Records an attempt; false when one was made for this enrolment inside the window. Synchronous, before any await. */
export function claimPasswordSetupAttempt(enrolmentDocumentId: string): boolean {
  const now = clock();
  prune(now);
  if (attempts.has(enrolmentDocumentId)) return false;
  attempts.set(enrolmentDocumentId, now);
  return true;
}

/** Never throws. Logs one line naming only the two document ids, the trigger and the outcome. */
export async function sendEnrolmentPasswordSetup(host: Core.Strapi, target: PasswordSetupTarget, trigger: "approval" | "resend"): Promise<PasswordSetupOutcome> {
  const log = (outcome: PasswordSetupOutcome, reason?: "configuration" | "unavailable" | "timeout") => {
    host.log.info(JSON.stringify({ event: "lms.enrolment.password_setup_email", enrolmentDocumentId: target.enrolmentDocumentId,
      userDocumentId: target.userDocumentId, trigger, outcome, ...(reason ? { reason } : {}) }));
    return outcome;
  };
  let config: ReturnType<typeof readKeycloakProvisioningConfig>;
  try { config = readKeycloakProvisioningConfig(); } catch { return log("failed", "configuration"); }
  if (!config) return log("not-configured");
  let hours: number;
  try { hours = readPasswordSetupLifespanHours(); } catch { return log("failed", "configuration"); }
  const publicUrl = readExamConfig().publicUrl;
  if (!target.externalSubject || !publicUrl) return log("failed", "configuration");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PASSWORD_SETUP_TIMEOUT_MS);
  try {
    await new KeycloakAdminClient(config).executeActionsEmail(target.externalSubject, ["UPDATE_PASSWORD"], controller.signal, {
      clientId: LMS_PASSWORD_SETUP_CLIENT_ID, redirectUri: `${publicUrl}/sign-in`, lifespanSeconds: hours * 3600,
    });
    return log("sent");
  } catch (error) {
    const code = error instanceof KeycloakRevocationError ? error.code : undefined;
    return log("failed", code === "KEYCLOAK_TIMEOUT" ? "timeout" : code === "KEYCLOAK_CONFIG" ? "configuration" : "unavailable");
  } finally { clearTimeout(timer); }
}

export function passwordSetupAttemptAvailable(enrolmentDocumentId: string): boolean {
  prune(clock());
  return !attempts.has(enrolmentDocumentId);
}

const LEAD = "api::lms-enrolment.lms-enrolment";
const refusal = (status: 400 | 404 | 409, message: string): never => {
  const name = { 400: "ValidationError", 404: "NotFoundError", 409: "ConflictError" }[status];
  throw Object.assign(new Error(message), { status, name, expose: true });
};
type LeadRow = { documentId: string; enrolmentStatus?: string; provisionedUser?: {
  documentId: string; accountStatus?: string; protected?: boolean; externalSubject?: string | null;
  sourceExternalId?: string | null; sourceIdentityKey?: string | null; identitySource?: unknown } | null };

/** Resend for an APPROVED enrolment whose LMS-enrolled user can still set a password; at most once a minute. @public Backend tests load it by its compiled path. */
export async function resendEnrolmentPasswordSetup(host: Core.Strapi, enrolmentDocumentId: unknown): Promise<PasswordSetupOutcome> {
  if (typeof enrolmentDocumentId !== "string" || !/^[a-z0-9]{24}$/.test(enrolmentDocumentId)) return refusal(400, "Invalid request.");
  const lead = await host.db.query(LEAD).findOne({ where: { documentId: enrolmentDocumentId },
    populate: { provisionedUser: { populate: { identitySource: true } } } }) as LeadRow | null;
  if (!lead) return refusal(404, "LMS enrolment was not found.");
  const user = lead.provisionedUser;
  if (lead.enrolmentStatus !== "APPROVED" || !user || user.accountStatus !== "active" || user.protected
    || user.identitySource || user.sourceExternalId || user.sourceIdentityKey || !user.externalSubject) {
    return refusal(409, "A password setup email cannot be sent for this enrolment.");
  }
  if (!claimPasswordSetupAttempt(enrolmentDocumentId)) return refusal(409, "A password setup email was sent less than a minute ago. Try again shortly.");
  return sendEnrolmentPasswordSetup(host, { enrolmentDocumentId, userDocumentId: user.documentId, externalSubject: user.externalSubject }, "resend");
}


/** Admitted portal resend is replay-safe; delivery starts only after the audited request commits. */
export async function resendAdminPasswordSetup(host: Core.Strapi, actor: import("../audit/admin-context").AdminActor, id: string,
  body: { expectedUpdatedAt: string; requestId: string }): Promise<{ passwordSetup: PasswordSetupOutcome }> {
  const { runAdminRequest } = await import("../audit/replay");
  const { lockedLead, checkVersion, writeLifecycle, refuse } = await import("./lifecycle");
  const { validateLmsInput } = await import("../http/schemas");
  if (actor.operation !== "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/password_setup") return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-resend-password-setup", { params: { enrolmentId: id }, body: { data: body } });
  let lead: import("../model/rules").LmsRow;
  let target: PasswordSetupTarget;
  await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => {
      lead = await lockedLead(host, actor, id);
      const user = lead.provisionedUser as import("../model/rules").LmsRow | null;
      if (lead.enrolmentStatus !== "APPROVED" || !user || user.accountStatus !== "active" || user.protected || user.identitySource || user.sourceExternalId || user.sourceIdentityKey || !user.externalSubject) {
        return refuse(409, "PASSWORD_SETUP_UNAVAILABLE", "A password setup email cannot be sent for this enrolment.");
      }
      target = { enrolmentDocumentId: id, userDocumentId: user.documentId, externalSubject: String(user.externalSubject) };
    },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      if (!passwordSetupAttemptAvailable(id)) return refuse(409, "PASSWORD_SETUP_THROTTLED", "A password setup email was sent less than a minute ago. Try again shortly.");
      await writeLifecycle(host, actor, lead, {});
      return { outcome: { enrolmentId: id, status: "requested" }, event: { eventType: "PASSWORD_SETUP_REQUESTED", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: target.userDocumentId, payload: { deliveryOutcome: "unknown" } } };
    },
    deliver: async () => claimPasswordSetupAttempt(id) ? sendEnrolmentPasswordSetup(host, target, "resend") : "failed",
  });
  const events = await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { targetType: "enrolment", targetDocumentId: id, eventType: "PASSWORD_SETUP_REQUESTED",
    correlationId: body.requestId, actor: { documentId: actor.documentId } } });
  const delivered = events.find(event => !(event.payload as { _request?: unknown })?._request);
  const outcome = (delivered?.payload as { deliveryOutcome?: string } | undefined)?.deliveryOutcome;
  return { passwordSetup: outcome === "sent" || outcome === "not-configured" ? outcome : "failed" };
}
