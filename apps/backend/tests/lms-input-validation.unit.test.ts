import assert from "node:assert/strict";
import test from "node:test";

import { LMS_INPUTS, LMS_SCHEMAS, lmsStableOrder, validateLmsInput, validateLmsValue } from "../src/lms/http/schemas";

type Schema = { const?: unknown; enum?: unknown[]; type?: string | string[]; required?: string[]; properties?: Record<string, Schema>;
  items?: Schema; minItems?: number; minimum?: number; minLength?: number; format?: string; pattern?: string; $ref?: string; oneOf?: Schema[]; anyOf?: Schema[] };
const id = "a".repeat(24);

/** The smallest value that a schema takes. */
function sample(schema: Schema): unknown {
  if (schema.$ref) return sample((LMS_SCHEMAS as unknown as Record<string, Schema>)[schema.$ref.split("/").at(-1)!]);
  if ("const" in schema) return schema.const;
  if (schema.enum) return schema.enum[0];
  const choice = schema.oneOf ?? schema.anyOf;
  if (choice) return sample(choice[0]);
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (type === "object") return Object.fromEntries((schema.required ?? []).map((key) => [key, sample(schema.properties![key])]));
  if (type === "array") return Array.from({ length: schema.minItems ?? 0 }, () => sample(schema.items!));
  if (type === "integer" || type === "number") return schema.minimum ?? 0;
  if (type === "boolean") return true;
  if (schema.format === "date-time") return "2026-11-06T01:01:01.000Z";
  if (schema.format === "email") return "learner@example.test";
  if (schema.format === "date") return "2026-11-06";
  const matching = [id, "2026-11-06T01:01:01.000Z", "12345678-1234-1234-1234-123456789abc", "https://example.test", "09:30", "0".repeat(64)]
    .find((value) => schema.pattern && new RegExp(schema.pattern).test(value));
  if (matching && schema.pattern !== "^\\S(?:[\\s\\S]*\\S)?$") return matching;
  return "example".padEnd(schema.minLength ?? 0, "x");
}

test("every operation takes its smallest input and refuses anything more", () => {
  const operations = Object.entries(LMS_INPUTS);
  assert.ok(operations.length >= 119, String(operations.length));
  for (const [operation, input] of operations) {
    const params = Object.fromEntries(Object.entries(input.parameters).map(([key, schema]) => [key, sample(schema as Schema)]));
    const request = input.request as { schema: Schema } | null;
    const body = request ? sample(request.schema) : undefined;
    const query = sample(input.query as Schema) as Record<string, unknown>;
    const valid = { params, query: Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value)])), body };
    assert.doesNotThrow(() => validateLmsInput(operation, valid), operation);
    assert.throws(() => validateLmsInput(operation, { ...valid, params: { ...params, forged: id } }), operation);
    assert.throws(() => validateLmsInput(operation, { ...valid, query: { ...valid.query, populate: "*" } }), operation);
    for (const [key, value] of Object.entries(params)) if (value === id) {
      assert.throws(() => validateLmsInput(operation, { ...valid, params: { ...params, [key]: "123" } }), `${operation} ${key}`);
    }
    if (!request) { assert.throws(() => validateLmsInput(operation, { ...valid, body: { data: {} } }), operation); continue; }
    assert.throws(() => validateLmsInput(operation, { ...valid, body: { ...(body as object), owner: id } }), operation);
    assert.throws(() => validateLmsInput(operation, { ...valid, body: { data: { ...(body as { data?: object }).data, owner: id } } }), operation);
  }
});

test("pagination has its defaults and bounds, refuses a repeated key and orders ties by documentId", () => {
  const input = { query: { pageSize: "100" }, querystring: "pageSize=100" };
  assert.deepEqual(validateLmsInput("lms/list-classes", input).query, { page: 1, pageSize: 100 });
  assert.deepEqual(input.query, { pageSize: "100" });
  for (const pageSize of ["0", "-1", "101", "1.2", ["25"], Infinity]) assert.throws(() => validateLmsInput("lms/list-classes", { query: { pageSize } }));
  assert.throws(() => validateLmsInput("lms/list-classes", { query: { page: "1" }, querystring: "page=1&page=2" }));
  assert.throws(() => validateLmsInput("lms/list-classes", { query: { page: "1" }, querystring: "page=2" }));
  assert.deepEqual(lmsStableOrder([{ updatedAt: "desc" }, { documentId: "desc" }]), [{ updatedAt: "desc" }, { documentId: "asc" }]);
});

test("a refused input reaches nothing after it", () => {
  let reached = 0;
  for (const data of [{ submissionText: "ok", status: "PUBLISHED" }, { owner: id }, { submissionText: "x".repeat(100_001) }]) {
    assert.throws(() => { validateLmsInput("lms/update-writing-submission", { params: { submissionId: id }, body: { data } }); reached += 1; });
  }
  assert.equal(reached, 0);
});

test("nested answers are bounded, with unique indices", () => {
  const save = (answers: unknown) => validateLmsInput("lms/save-online-test-attempt", { params: { testId: id, attemptId: id }, body: { data: { answers } } });
  assert.doesNotThrow(() => save([{ questionId: id, selectedOptionIndices: [0, 2] }]));
  for (const answers of [[{ questionId: id, selectedOptionIndices: [0, 0] }], [{ questionId: id, selectedOptionIndices: [-1] }],
    [{ questionId: id, selectedOptionIndices: [0], correct: true }], Array(1001).fill({ questionId: id, selectedOptionIndices: [] })]) assert.throws(() => save(answers));
});

test("an action takes an empty object, and a version is a UTC instant", () => {
  const params = { submissionId: id };
  assert.doesNotThrow(() => validateLmsInput("lms/submit-writing-submission", { params, body: { data: {} } }));
  assert.throws(() => validateLmsInput("lms/submit-writing-submission", { params }));
  const publish = (expectedUpdatedAt: string) => validateLmsInput("lms/publish-writing-mark", { params, body: { data: { expectedUpdatedAt } } });
  for (const value of ["bad", "2026-11-06", "2026-11-06T01:01:01", "2026-02-31T01:01:01Z", "x".repeat(100)]) assert.throws(() => publish(value), value);
  assert.doesNotThrow(() => publish("2026-11-06T01:01:01.000Z"));
});

test("a response with a secret or a malformed documentId is refused at any depth", () => {
  const answer = (module: object) => validateLmsValue(LMS_SCHEMAS.LmsGetClassResponse, { data: { documentId: id, modules: [module] } });
  assert.doesNotThrow(() => answer({ documentId: id }));
  for (const module of [{ documentId: "123" }, { documentId: id, providerToken: "private" }]) assert.throws(() => answer(module));
});

test("membership takes no input and answers one boolean", () => {
  assert.doesNotThrow(() => validateLmsInput("getLmsMeMembership", {}));
  for (const input of [{ params: { userId: id } }, { query: { user: id } }, { body: {} }, { querystring: `user=${id}` }]) {
    assert.throws(() => validateLmsInput("getLmsMeMembership", input));
  }
  const answer = (data: object) => validateLmsValue(LMS_SCHEMAS.LmsMeMembershipResponse, { data });
  for (const hasStudentEnrolment of [true, false]) assert.doesNotThrow(() => answer({ hasStudentEnrolment }));
  for (const data of [{}, { hasStudentEnrolment: "true" }, { hasStudentEnrolment: true, studentClassIds: [id] }]) assert.throws(() => answer(data));
});

test("an administrator's change has a UTC version, a UUID and a reason, and only the roll takes no version", () => {
  const data = { expectedUpdatedAt: "2026-12-06T00:00:00.000Z", requestId: "12345678-1234-1234-1234-123456789abc", reason: "Reviewed" };
  const reject = (value: object) => validateLmsInput("lms/admin-reject-enrolment", { params: { enrolmentId: id }, body: { data: value } });
  assert.doesNotThrow(() => reject(data));
  for (const change of [{ actor: id }, { requestId: "bad" }, { expectedUpdatedAt: null }, { expectedUpdatedAt: "2026-12-06T01:00:00+01:00" }, { reason: " " }]) {
    assert.throws(() => reject({ ...data, ...change }), JSON.stringify(change));
  }
  assert.doesNotThrow(() => validateLmsInput("lms/admin-correct-session-roll", { params: { sessionId: id }, body: { data: { ...data, expectedUpdatedAt: null, entries: [] } } }));
  assert.doesNotThrow(() => validateLmsInput("lms/legacy-admin-approve-enrolment", { params: { enrolmentId: id }, body: { data: {} } }));
});
