import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { EXAM_PUBLIC_URL_WARNING, examPublicUrlWarning, readExamConfig, redeemedWindowExpiresAt } from "../src/lms/exam/config";
import { examFailure, hashExamToken, isExamToken, newExamToken } from "../src/lms/exam/token-service";
import { consumeExamDatabaseWrite, runExamWrite } from "../src/lms/exam/capability";
import { assignmentDeliveryDatabaseWrite, examTokenDatabaseWrite } from "../src/lms/model/attempt";

test("exam tokens have 256 bits, canonical base64url encoding and SHA-256-only storage identity", () => {
  const values = new Set(Array.from({ length: 100 }, () => newExamToken()));
  assert.equal(values.size, 100);
  for (const value of values) {
    assert.equal(value.length, 43); assert.equal(Buffer.from(value, "base64url").length, 32);
    assert.ok(isExamToken(value)); assert.match(hashExamToken(value), /^[a-f0-9]{64}$/);
    assert.equal(hashExamToken(value), hashExamToken(value)); assert.notEqual(value, hashExamToken(value));
  }
  for (const value of [null, undefined, [], "", "a".repeat(42), "a".repeat(44), "+".repeat(43), "_".repeat(43)]) assert.equal(isExamToken(value), false);
});

test("exam TTL defaults to 48, accepts 1..168 and refuses invalid values without echoing them", () => {
  assert.equal(readExamConfig({}).ttlHours, 48);
  for (let hours = 1; hours <= 168; hours++) assert.equal(readExamConfig({ LMS_EXAM_LINK_TTL_HOURS: String(hours) }).ttlHours, hours);
  for (const value of ["", "0", "169", "-1", "1.5", " 2", "2 ", "01", "1e2", "Infinity", "sensitive-value"]) {
    assert.throws(() => readExamConfig({ LMS_EXAM_LINK_TTL_HOURS: value }), error =>
      error instanceof Error && error.message === "LMS_EXAM_LINK_TTL_HOURS must be an integer from 1 to 168.");
  }
  assert.ok(Object.isFrozen(readExamConfig({})));
});

test("a malformed LMS_PUBLIC_URL warns by name only; a valid or unset origin does not", () => {
  assert.equal(EXAM_PUBLIC_URL_WARNING, "LMS_PUBLIC_URL is not a valid public origin (an absolute http or https origin with no path, query, fragment or trailing slash); exam-link sends are unavailable until it is corrected.");
  for (const url of ["relative", "https://school.example/", "https://school.example/path", "https://school.example?x=y", "https://school.example#x",
    "https://user:pass@school.example", "file:///tmp/exam", "javascript:alert(1)"]) {
    const warning = examPublicUrlWarning({ LMS_PUBLIC_URL: url });
    assert.equal(warning, EXAM_PUBLIC_URL_WARNING);
    assert.equal(warning!.includes(url), false);
  }
  for (const environment of [{}, { LMS_PUBLIC_URL: "" }, { LMS_PUBLIC_URL: "https://school.example" }, { LMS_PUBLIC_URL: "http://localhost:3010" }]) {
    assert.equal(examPublicUrlWarning(environment), null);
  }
});

test("only an absolute http(s) origin enables sending", () => {
  for (const url of ["https://school.example", "http://localhost:3010"]) assert.equal(readExamConfig({ LMS_PUBLIC_URL: url }).publicUrl, url);
  for (const url of ["", "relative", "https://school.example/", "https://school.example/path", "https://school.example?x=y", "https://school.example#x",
    "https://user:pass@school.example", "file:///tmp/exam", "javascript:alert(1)"]) assert.equal(readExamConfig({ LMS_PUBLIC_URL: url }).publicUrl, null);
});

test("redemption extends the first-start window with the original-expiry upper bound", () => {
  const now = new Date("2026-11-15T00:00:00.000Z");
  assert.equal(redeemedWindowExpiresAt(new Date("2026-11-16T00:00:00Z"), now, 3600).toISOString(), "2026-11-15T01:10:00.000Z");
  assert.equal(redeemedWindowExpiresAt(new Date("2026-11-16T00:00:00Z"), now).toISOString(), "2026-11-15T03:00:00.000Z");
  assert.equal(redeemedWindowExpiresAt(new Date("2026-11-14T23:00:00Z"), now).toISOString(), "2026-11-15T02:00:00.000Z");
  assert.throws(() => redeemedWindowExpiresAt(new Date(NaN), now), /LMS_EXAM_WINDOW_INVALID/);
});

test("exam errors carry fixed messages with no token or configuration content", () => {
  for (const status of [400, 404, 409, 503] as const) assert.throws(() => examFailure(status), error =>
    error instanceof Error && (error as Error & { status: number }).status === status && error.message.length < 80);
});

function capabilityHost() {
  const trx = {} as Knex.Transaction, tokenModel = {}, assignmentModel = {};
  const host = { db: { inTransaction: () => true, transaction: async () => ({ get: () => trx }),
    metadata: { get: (uid: string) => uid.includes("attempt-token") ? tokenModel : assignmentModel },
    query: () => ({ findOne: async () => ({ assignment: { id: 7 } }), findMany: async () => [{ sentAt: null, sendCount: 0 }] }),
  } } as unknown as Core.Strapi;
  return { host, trx, tokenModel, assignmentModel };
}

test("capability consumes exactly one write of the same object, host, transaction and assignment", async () => {
  const { host, trx, tokenModel } = capabilityHost();
  const binding = { host, trx, assignmentId: 7, targetId: 12, purpose: "token-expire" as const };
  await runExamWrite(binding, { expiresAt: "2026-11-15T00:00:00Z" }, async data => {
    const event = { action: "beforeUpdate", model: tokenModel, params: { where: { id: 12 }, data } };
    assert.equal(await consumeExamDatabaseWrite(host, { ...event, params: { ...event.params, data: { ...data } } }), false);
    assert.equal(await consumeExamDatabaseWrite(host, { ...event, params: { ...event.params, where: { id: 13 } } }), false);
    assert.equal(await consumeExamDatabaseWrite(host, { ...event, action: "beforeUpdateMany" }), false);
    assert.equal(await consumeExamDatabaseWrite({} as Core.Strapi, event), false);
    assert.equal(await consumeExamDatabaseWrite(host, event), true);
    assert.equal(await consumeExamDatabaseWrite(host, event), false);
  });
  await assert.rejects(runExamWrite(binding, { expiresAt: "2026-11-15T00:00:00Z" }, async () => undefined), /LMS_EXAM_WRITE_NOT_GUARDED/);
  await assert.rejects(runExamWrite(binding, { expiresAt: "2026-11-15T00:00:00Z", usedAt: null }, async () => undefined), /LMS_EXAM_CAPABILITY_INVALID/);
});

test("ordinary database writes cannot mutate tokens or delivery bookkeeping", async () => {
  const { host, tokenModel, assignmentModel } = capabilityHost();
  await assert.rejects(examTokenDatabaseWrite(host, { action: "beforeCreate", model: tokenModel, params: { data: {} } }), { code: "LMS_EXAM_TOKEN_WRITE_FORBIDDEN" });
  await assert.rejects(assignmentDeliveryDatabaseWrite(host, { action: "beforeUpdate", model: assignmentModel,
    params: { where: { id: 7 }, data: { sendCount: 1 } } }), { code: "LMS_SERVER_OWNED_FIELD" });
  await assignmentDeliveryDatabaseWrite(host, { action: "beforeUpdate", model: assignmentModel,
    params: { where: { id: 7 }, data: { sendCount: 0 } } });
});


test("residual admission accepts only unbound MODULE and refuses every ENTRANCE purpose", async () => {
  const { assertLegacyExamPurpose, preparePlacementExamLink, PLACEMENT_SEND_OPERATION } = await import("../src/lms/exam/token-service");
  for (const row of [{ purpose: "PLACEMENT" }, { purpose: "MODULE", enrolment: { documentId: "a".repeat(24) } }]) assert.throws(() => assertLegacyExamPurpose(row), { status: 404 });
  for (const purpose of [undefined, null]) assert.doesNotThrow(() => assertLegacyExamPurpose({ onlineTest: { testType: "MODULE" }, purpose, enrolment: null }));
  for (const row of [{}, { onlineTest: { testType: "ENTRANCE" } }, { onlineTest: { testType: "MODULE" }, purpose: "ENTRANCE" }]) assert.throws(() => assertLegacyExamPurpose(row), { status: 404 });
  const { host } = capabilityHost();
  await assert.rejects(preparePlacementExamLink(host, "a".repeat(24), { kind: "idambox", documentId: "b".repeat(24), operation: PLACEMENT_SEND_OPERATION }), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
});

test("placement delivery write has no legacy sender relation and consumes one versioned assignment update", async () => {
  const { host, trx, assignmentModel } = capabilityHost();
  const binding = { host, trx, assignmentId: 7, targetId: 7, purpose: "assignment-placement-send" as const };
  const values = { sentAt: "2026-12-10T00:00:00.000Z", sendCount: 1 };
  await runExamWrite(binding, values, async data => {
    assert.equal(await consumeExamDatabaseWrite(host, { action: "beforeUpdateMany", model: assignmentModel, params: { where: { id: 7 }, data } }), false);
    assert.equal(await consumeExamDatabaseWrite(host, { action: "beforeUpdate", model: assignmentModel, params: { where: { id: 8 }, data } }), false);
    assert.equal(await consumeExamDatabaseWrite(host, { action: "beforeUpdate", model: assignmentModel, params: { where: { id: 7 }, data } }), true);
  });
  await assert.rejects(runExamWrite(binding, { ...values, lastSentBy: 1 }, async () => undefined), /LMS_EXAM_CAPABILITY_INVALID/);
});

test("exam media matches one raw lowercase documentId without broadening the original four operations", async () => {
  const { examOperation, EXAM_OPERATIONS } = await import("../src/policies/lms-exam-token");
  const { validateLmsInput } = await import("../src/lms/http/schemas");
  const id = "abc123".repeat(4), base = "/api/v1/lms/exam/files/";
  assert.equal(Object.keys(EXAM_OPERATIONS).length, 4);
  for (const [key, operation] of Object.entries(EXAM_OPERATIONS)) {
    const [method, route] = key.split(":");
    assert.equal(examOperation(method, route), operation);
    assert.equal(examOperation(method, route.toUpperCase() + "/"), operation);
  }
  for (const route of [base + id, base + id + "/", "/API/V1/LMS/EXAM/FILES/" + id]) assert.equal(examOperation("GET", route), "get-exam-file");
  for (const raw of [id.toUpperCase(), id.slice(1), id + "a", id + ".png", id + "/extra", id + "//", id + "%2f", id + "%5C", "%61".repeat(24)])
    assert.equal(examOperation("GET", base + raw), undefined);
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) assert.equal(examOperation(method, base + id), undefined);
  validateLmsInput("lms/get-exam-file", { params: { fileId: id } });
  for (const input of [{ params: { fileId: id.toUpperCase() } }, { params: { fileId: id }, query: { token: "refused" } },
    { params: { fileId: id }, body: { token: "refused" } }, { params: { fileId: id }, querystring: "token=refused" }])
    assert.throws(() => validateLmsInput("lms/get-exam-file", input), { status: 400 });
});

test("media URL logger boundary hides rejected query credentials and keeps private error headers", async () => {
  const { default: logger } = await import("../src/middlewares/scim-request-logger");
  const headers = new Map<string, string>(); let rawCalls = 0;
  const host = { middleware: () => () => async (_ctx: unknown, next: () => Promise<void>) => { rawCalls++; await next(); } };
  const boundary = logger({}, { strapi: host as never });
  const context = (route: string) => ({ path: route, set: (key: string, value: string) => { headers.set(key, value); } });
  for (const route of ['/api/v1/lms/exam/files/' + 'a'.repeat(24), '/API/V1/LMS/EXAM/FILES/invalid']) {
    await assert.rejects(boundary(context(route) as never, async () => { throw new Error('closed refusal'); }), /closed refusal/);
    assert.equal(headers.get('Cache-Control'), 'no-store'); assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  }
  assert.equal(rawCalls, 0);
  await boundary(context('/api/v1/lms/exam/session') as never, async () => {});
  assert.equal(rawCalls, 1);
});
