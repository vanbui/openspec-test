import assert from "node:assert/strict";
import type { Core } from "@strapi/strapi";
import type * as AdminContext from "../../src/lms/audit/admin-context";
import type { GateState } from "../../src/platform/function-api-gate";

/** Drive the real policies using an isolated stored-grant reader; never forge their private state slots. */
export async function auditActor(host: Core.Strapi, documentId: string, modules: {
  context: typeof AdminContext;
  gate: typeof import("../../src/platform/function-api-gate");
  scope: typeof import("../../src/policies/lms-record-scope");
}, operation = "GET:/api/v1/lms/admin/enrolments", capture?: (state: GateState) => void, params?: Record<string, string>) {
  const previous = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  const reader = { documents: () => ({ findMany: async () => [] }), db: { query: (uid: string) => ({
    findOne: async () => ({ id: 1, documentId, email: "admin@example.test", accountStatus: "active", grantsGeneration: 0, ...(uid === "api::lms-guardian-link.lms-guardian-link" ? { student: { documentId } } : {}),
      ...(uid === "api::lms-import-preview.lms-import-preview" ? { actor: { documentId }, status: "READY", expiresAt: new Date(Date.now() + 1800000).toISOString() } : {}),
      // Placement-assignment admission needs the target shape the scope rule reads; services recheck the stored row under locks.
      ...(uid === "api::lms-online-test-assignment.lms-online-test-assignment" ? { student: { documentId }, onlineTest: { testType: "ENTRANCE", deliveryMode: "ONLINE" } } : {}) }),
    findMany: async (args: { where?: { birthright?: unknown } }) => uid === "api::application.application" ? [{ applicationStatus: "active" }]
      : uid === "api::role.role" ? args.where?.birthright ? [] : [{ name: "LMS Administrator", birthright: false, functions: [{ functionApis: [{ url: operation }] }] }] : [],
  }) } };
  const state: GateState = { idamboxUser: { documentId }, idamboxClient: { application: "lms", clientId: "audit-test" } };
  try {
    assert.equal((await modules.gate.evaluateFunctionApiGate(reader as never, state, { application: "lms", operation })).ok, true);
    assert.equal(await modules.scope.default({ state, params }, { operation }, { strapi: reader } as never), true);
    capture?.(state);
    return modules.context.admittedAdminActor(host, state, operation);
  } finally {
    if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous;
  }
}
