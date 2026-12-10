import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { serveAdminSessions } from "../src/lms/admin/timetable/reads";
import type { AcademicContext } from "../src/lms/http/academic";
import { LMS_SCHEMAS, validateLmsValue } from "../src/lms/http/schemas";
import * as context from "../src/lms/audit/admin-context";
import * as gate from "../src/platform/function-api-gate";
import * as scope from "../src/policies/lms-record-scope";
import { auditActor } from "./helpers/lms-admin-admission";

const id = "a".repeat(24), cls = "b".repeat(24), campus = "c".repeat(24);
test("Admin session read uses centre-day bounds, exact filters and the approved safe envelope", async () => {
  const requests: Record<string, unknown>[] = [];
  const host = { db: { query: () => ({ findOne: async () => ({ id: 1, documentId: id, email: "admin@example.test", accountStatus: "active" }),
    findMany: async (query: Record<string, unknown>) => { requests.push(query); return [{ id: 1, documentId: id, updatedAt: Date.parse("2026-12-09T00:00:00Z"), status: "SCHEDULED", kind: "REGULAR", startsAt: "2026-12-07T00:00:00Z", endsAt: "2026-12-07T01:00:00Z", lmsClass: { documentId: cls, className: "Class", students: [{ email: "sentinel" }], subjectLevel: { displayName: "Maths 5" } }, campus: { documentId: campus, name: "North" }, room: "1", onlineLink: null, password: "sentinel" }]; } }) } } as unknown as Core.Strapi;
  let state: unknown;
  await auditActor(host, id, { context, gate, scope }, "GET:/api/v1/lms/admin/sessions", value => { state = value; });
  const ctx = (query: unknown) => ({ state, params: {}, query }) as AcademicContext;
  const result = await serveAdminSessions(host, ctx({ from: "2026-12-07", to: "2026-12-07", classId: cls, campusId: campus }));
  validateLmsValue(LMS_SCHEMAS.LmsAdminPortalListSessionsResponse, result);
  assert.equal(result.data.sessions[0].updatedAt, "2026-12-09T00:00:00.000Z");
  assert.equal(result.data.sessions.length, 1); assert.equal(JSON.stringify(result).includes("sentinel"), false);
  assert.deepEqual((requests[0] as { where: unknown }).where, { startsAt: { $gte: "2026-12-06T13:00:00.000Z", $lt: "2026-12-07T13:00:00.000Z" }, lmsClass: { documentId: cls }, campus: { documentId: campus } });
  for (const query of [{ from: "2026-12-07", to: "2027-01-20" }, { from: "2026-12-08", to: "2026-12-07" }, { from: "2026-02-31", to: "2026-03-01" }, { from: "2026-12-07" }]) await assert.rejects(serveAdminSessions(host, ctx(query)), { status: 400 });
  assert.equal(requests.length, 1);
  await assert.rejects(serveAdminSessions(host, { state: {}, query: { from: "2026-12-07", to: "2026-12-07" } } as AcademicContext), /admission|access|context/i);
});
