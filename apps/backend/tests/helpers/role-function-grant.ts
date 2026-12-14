import assert from "node:assert/strict";
import type { AuthorizationHttpHarness } from "./strapi-http-harness";

type Json = Record<string, unknown>;
type Documents = {
  findMany: (query: Json) => Promise<Array<{ documentId: string; functions?: Array<{ documentId: string }> }>>;
  update: (query: { documentId: string; data: Json }) => Promise<unknown>;
};

/**
 * Runs `action` while the seeded Role `roleName` also holds the Functions `functionNames` in this test's database (a
 * mis-grant a later catalogue edit could make), then gives the Role its Functions back. Phase 22 D-09 (22-16) left the
 * Security Analyst Agent role with no Function, so the human-analyst-only refusals stay proven as defence in depth
 * through this mis-grant.
 */
export async function withRoleGrantedFunctions<T>(harness: AuthorizationHttpHarness, roleName: string, functionNames: string[], action: () => Promise<T>): Promise<T> {
  const { role, granted } = await harness.withBackendFixture(async (backend) => {
    const [found] = await (backend.documents("api::role.role") as unknown as Documents).findMany({ filters: { name: { $eq: roleName } }, populate: { functions: true }, limit: 1 });
    const functions = await (backend.documents("api::function.function") as unknown as Documents).findMany({ filters: { name: { $in: functionNames } }, limit: functionNames.length + 1 });
    assert.ok(found, `ROLE_GRANT_FIXTURE_MISSING_${roleName}`);
    assert.equal(functions.length, functionNames.length, `FUNCTION_GRANT_FIXTURE_MISSING_${functionNames.join("_")}`);
    return { role: found, granted: functions.map((entry) => entry.documentId) };
  });
  const held = (role.functions ?? []).map((entry) => entry.documentId);
  assert.ok(granted.every((documentId) => !held.includes(documentId)), `THE_ROLE_${roleName}_ALREADY_HOLDS_${functionNames.join("_")}`);
  const update = (functions: string[]) => harness.withBackendFixture(async (backend) =>
    (backend.documents("api::role.role") as unknown as Documents).update({ documentId: role.documentId, data: { functions } }));
  await update([...held, ...granted]);
  try {
    return await action();
  } finally {
    await update(held);
  }
}

/** The two edit Functions the Security Analyst Agent held at PHASE_22_BASE: the assessment and Risk edits. */
export const AGENT_BASE_EDIT_FUNCTIONS = ["Risk Assessment Details", "Risk Details"];
