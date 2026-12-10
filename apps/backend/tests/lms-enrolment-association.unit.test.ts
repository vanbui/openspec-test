import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { registerEnrolmentAssociationGuard } from "../src/lms/register";

test("association guard refuses lifecycle and provisioned-user inverses and tolerates unregistered plugin models", async () => {
  const enrolment = "api::lms-enrolment.lms-enrolment";
  const assignment = "api::lms-online-test-assignment.lms-online-test-assignment";
  const user = "api::idambox-user.idambox-user";
  const persisted: unknown[][] = [];
  const manager = Object.fromEntries(["attachRelations", "updateRelations", "deleteRelations"].map(method =>
    [method, async (...args: unknown[]) => { persisted.push(args); }]));
  const host = { db: {
    entityManager: manager,
    metadata: {
      has: (uid: string) => uid === user || uid === enrolment || uid === assignment,
      get: (uid: string) => {
        assert.ok(uid === user || uid === enrolment || uid === assignment, "never inspect an unregistered model");
        return { attributes: uid === user ? { enrolments: { target: enrolment, mappedBy: "provisionedUser" },
          successors: { target: enrolment, inversedBy: "predecessor" }, placementRows: { target: enrolment, mappedBy: "placementAssignment" } } : {} };
      },
    },
    lifecycles: { subscribe: () => undefined },
    query: () => ({ findOne: async () => ({ id: 1, enrolments: [{}], successors: [{}], provisionedUser: {}, predecessor: {}, placementRows: [{}], enrolment: {}, placementAssignment: {} }) }),
  } } as unknown as Core.Strapi;
  registerEnrolmentAssociationGuard(host, error => error);
  for (const [uid, field] of [[user, "enrolments"], [user, "successors"], [user, "placementRows"], [enrolment, "placementAssignment"], [assignment, "enrolment"], [enrolment, "provisionedUser"], [enrolment, "predecessor"]]) {
    for (const value of [null, [], { connect: [1] }, { disconnect: [1] }, { set: [] }]) {
      for (const method of ["attachRelations", "updateRelations"]) {
        await assert.rejects(manager[method](uid, 1, { [field]: value }), { code: "LMS_ENROLMENT_TRANSITION_FORBIDDEN" });
      }
    }
    await assert.rejects(manager.deleteRelations(uid, 1), { code: "LMS_ENROLMENT_TRANSITION_FORBIDDEN" });
  }
  assert.equal(persisted.length, 0);
  for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    await manager[method]("plugin::upload.file", 1, { unrelated: true });
    await manager[method]("api::csrm-risk.csrm-risk", 1, { unrelated: true });
  }
  await manager.updateRelations(user, 1, { roles: { connect: [2] } });
  assert.equal(persisted.length, 7, "other applications and identity-owner Role relations still pass through");
});
