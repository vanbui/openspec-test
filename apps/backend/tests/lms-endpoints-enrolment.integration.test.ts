import assert from "node:assert/strict";
import test from "node:test";
import { format } from "node:util";
import type { UID } from "@strapi/strapi";
import { LMS_SCHEMAS, validateLmsValue } from "../src/lms/http/schemas";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { assertReviewedLmsRoute, type ReviewedRoute } from "./helpers/lms-endpoint-runtime";
import router from "../src/api/lms-enrolment/routes/public-enrolment";

test("public enrolment mounts exactly the reviewed anonymous app-gated routes", () => {
  assert.ok(typeof router !== "function");
  assert.equal(router.type, "content-api");
  const routes = router.routes as ReviewedRoute[];
  // The single-learner form and the lms-phase-20-families-consent item 4 family form.
  assert.deepEqual(routes.map(route => `${route.method} ${route.path}`), ["POST /v1/lms/enrolments", "POST /v1/lms/family_enrolments"]);
  for (const route of routes) assertReviewedLmsRoute("lms-enrolment", "public-enrolment", route);
});

test("anonymous enrolment creates only one pending lead and acknowledges normalized duplicates privately", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_enrolment", {
    LMS_PUBLIC_RATE_LIMIT_SECRET: "enrolment-test-secret",
    LMS_PUBLIC_TRUSTED_PEERS: "127.0.0.1,::1,::ffff:127.0.0.1",
  });
  try {
    const { strapi } = runtime;
    const campus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "Enrolment Campus", code: "EC" } });
    const logs: string[] = [];
    for (const method of ["error", "warn", "info", "http", "verbose", "debug", "silly", "log"] as const) {
      t.mock.method(strapi.log, method, (...args: unknown[]) => { logs.push(format(...args)); });
    }
    let providerCalls = 0;
    const originalFetch = globalThis.fetch;
    t.after(() => { globalThis.fetch = originalFetch; });
    globalThis.fetch = async () => { providerCalls++; throw new Error("Unexpected provider call"); };
    // Cover every application table, including users, profiles, event logs, audits and jobs.
    const sideEffectUids = Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::")
      && !["api::lms-enrolment.lms-enrolment", "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket"].includes(uid));
    assert.ok(sideEffectUids.includes("api::idambox-job.idambox-job"));
    assert.ok(sideEffectUids.includes("api::lms-event-log.lms-event-log"));
    const sideEffectCounts = () => Promise.all(sideEffectUids.map(async uid =>
      [uid, await strapi.db.query(uid as UID.ContentType).count({})]));
    const before = await sideEffectCounts();
    const privateValues = new Set<string>();
    const remember = (fields: Record<string, unknown>) => {
      for (const field of ["firstName", "lastName", "contactEmail", "contactPhone", "guardianName", "guardianEmail", "guardianPhone"]) {
        if (typeof fields[field] === "string" && fields[field].trim()) privateValues.add(fields[field].trim().toLowerCase());
      }
    };
    const privateOutput = (body = "") => {
      const output = `${body}\n${logs.join("\n")}`.toLowerCase();
      for (const value of privateValues) assert.equal(output.includes(value), false, "submitted personal data stays private");
    };
    const unchanged = async (count: number) => {
      assert.deepEqual(await sideEffectCounts(), before);
      const leads = await strapi.db.query("api::lms-enrolment.lms-enrolment").findMany({ populate: ["provisionedUser"] });
      assert.equal(leads.length, count);
      for (const lead of leads) {
        assert.equal(lead.enrolmentStatus, "PENDING");
        assert.equal(lead.provisionedUser, null);
      }
      assert.equal(providerCalls, 0);
      privateOutput();
    };
    const data = { firstName: "  Marigold  ", lastName: "  Testfamily  ", contactEmail: "Marigold@Example.TEST",
      contactPhone: "  0400111222  ", guardianName: "  Guardianperson  ", guardianEmail: "Guardian@Example.TEST",
      guardianPhone: "  0400333444  ", campus: campus.documentId };
    const checkResponse = async (response: Response, status: number, count: number) => {
      const text = await response.text();
      assert.equal(response.status, status, text);
      validateLmsValue(status === 200 ? LMS_SCHEMAS.LmsCreateEnrolmentResponse : LMS_SCHEMAS.LmsError, JSON.parse(text));
      if (status === 200) assert.equal(text, '{"accepted":true}');
      if (status === 429) assert.match(response.headers.get("retry-after") ?? "", /^[1-9]\d*$/);
      privateOutput(text);
      await unchanged(count);
      return text;
    };
    const request = (fields: Record<string, unknown>, ip = "192.0.2.1") => {
      remember(fields);
      return runtime.request("/api/v1/lms/enrolments", { method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify({ data: fields }) });
    };
    const submit = async (fields: Record<string, unknown>, status: number, count: number, ip?: string) =>
      checkResponse(await request(fields, ip), status, count);
    const accepted = await submit(data, 200, 1);
    assert.equal(accepted, '{"accepted":true}');
    assert.equal(await submit(data, 200, 1), accepted);
    assert.equal(await submit({ ...data, contactEmail: "MARIGOLD@example.test", guardianEmail: "GUARDIAN@example.test" }, 200, 1), accepted);
    const lead = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({
      where: { contactEmail: "marigold@example.test" }, populate: ["campus", "provisionedUser"],
    });
    assert.ok(lead);
    assert.equal(lead.enrolmentStatus, "PENDING");
    assert.equal(lead.provisionedUser, null);
    assert.equal(lead.firstName, "Marigold");
    assert.equal(lead.lastName, "Testfamily");
    assert.equal(lead.contactPhone, "0400111222");
    assert.equal(lead.guardianName, "Guardianperson");
    assert.equal(lead.guardianEmail, "guardian@example.test");
    assert.equal(lead.guardianPhone, "0400333444");
    assert.equal(lead.campus.documentId, campus.documentId);

    const buckets = () => strapi.db.query("api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket").findMany({ orderBy: { id: "asc" } });
    // The limiter stores UTC wall time; PostgreSQL's timestamp column is read back by node-pg as host-local time,
    // so on PostgreSQL the read is converted back to UTC wall time before comparing (any host time zone).
    const utcIso = (value: unknown) => {
      const date = new Date(value as string | Date);
      if (strapi.db.dialect.client !== "postgres") return date.toISOString();
      return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(),
        date.getSeconds(), date.getMilliseconds())).toISOString();
    };
    const budgetBefore = await buckets();
    const refusedData = { ...data, contactEmail: "refused@example.test" };
    const invalid: [string, Record<string, unknown>][] = [
      ...["unknownField", "enrolmentStatus", "provisionedUser", "class", "classPreference", "idamboxUser", "role", "source"].map(
        field => [field, { ...refusedData, [field]: "unsupported" }] as [string, Record<string, unknown>]),
      ...["firstName", "lastName", "contactEmail", "campus"].map(field => {
        const fields: Record<string, unknown> = { ...refusedData }; delete fields[field];
        return [`missing ${field}`, fields] as [string, Record<string, unknown>];
      }),
      ...["firstName", "lastName", "guardianName"].map(field => [`over-length ${field}`, { ...refusedData, [field]: "n".repeat(121) }] as [string, Record<string, unknown>]),
      ...["contactEmail", "guardianEmail"].map(field => [`over-length ${field}`, { ...refusedData, [field]: `${"a".repeat(242)}@example.test` }] as [string, Record<string, unknown>]),
      ...["contactPhone", "guardianPhone"].map(field => [`over-length ${field}`, { ...refusedData, [field]: "1".repeat(41) }] as [string, Record<string, unknown>]),
      ["invalid email", { ...refusedData, contactEmail: "invalid-email" }],
    ];
    for (const [name, fields] of invalid) await t.test(`${name} is refused before claiming a form budget`, async () => {
      await submit(fields, 400, 1);
      assert.deepEqual(await buckets(), budgetBefore);
    });
    await t.test("malformed JSON, oversized JSON and non-JSON bodies refuse before any write", async () => {
      const budgetBeforeTransport = await buckets();
      remember(refusedData);
      for (const [type, body, expected] of [
        ["application/json", JSON.stringify({ data: refusedData }).slice(0, -1), 400],
        ["application/json", JSON.stringify({ data: { ...refusedData, padding: "x".repeat(16384) } }), 413],
        ["text/plain", JSON.stringify({ data: refusedData }), 415],
      ] as const) {
        await checkResponse(await runtime.request("/api/v1/lms/enrolments", {
          method: "POST", headers: { "content-type": type }, body,
        }), expected, 1);
        assert.deepEqual(await buckets(), budgetBeforeTransport);
      }
    });
    await t.test("disabled LMS refuses a valid form before claiming a budget or writing", async () => {
      const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
      const budgetBeforeDisabled = await buckets();
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try {
        await submit(refusedData, 403, 1, "192.0.2.20");
        assert.deepEqual(await buckets(), budgetBeforeDisabled);
      } finally {
        if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED;
        else process.env.IDAMBOX_APP_LMS_ENABLED = saved;
      }
    });
    await t.test("unknown campus is a generic validation refusal without creating a lead", async () => {
      const text = await submit({ ...refusedData, campus: "z".repeat(24) }, 400, 1);
      assert.equal(text.includes("z".repeat(24)), false);
      const error = JSON.parse(text) as { error: { name: string } };
      assert.equal(error.error.name, "ValidationError");
    });
    await t.test("the fourth normalized contact submission in an hour is refused across distinct IPs", async subtest => {
      subtest.mock.method(Date, "now", () => Date.parse("2026-01-01T00:00:10Z"));
      const contact = { ...data, contactEmail: "Contactbudget@Example.TEST" };
      const first = await submit(contact, 200, 2, "192.0.2.31");
      assert.equal(await submit({ ...contact, contactEmail: "contactbudget@example.test" }, 200, 2, "192.0.2.32"), first);
      assert.equal(await submit({ ...contact, contactEmail: "CONTACTBUDGET@example.test" }, 200, 2, "192.0.2.33"), first);
      const full = await buckets();
      await submit({ ...contact, contactEmail: "contactbudget@EXAMPLE.TEST" }, 429, 2, "192.0.2.34");
      assert.deepEqual(await buckets(), full, "denial rolls back both form dimensions");
      assert.ok(full.some(row => row.count === 3 && utcIso(row.expiresAt) === "2026-01-01T01:00:00.000Z"));
    });
    await t.test("the sixth submission from an IP in fifteen minutes is refused with distinct contacts", async subtest => {
      subtest.mock.method(Date, "now", () => Date.parse("2026-01-02T00:00:10Z"));
      for (let i = 0; i < 5; i++) {
        await submit({ ...data, contactEmail: `ipbudget${i}@example.test` }, 200, 3 + i, "192.0.2.40");
      }
      const full = await buckets();
      await submit({ ...data, contactEmail: "ipbudget-denied@example.test" }, 429, 7, "192.0.2.40");
      assert.deepEqual(await buckets(), full);
      assert.ok(full.some(row => row.count === 5 && utcIso(row.expiresAt) === "2026-01-02T00:15:00.000Z"));
    });
    await t.test("three concurrent normalized duplicates create exactly one pending unlinked lead", async subtest => {
      subtest.mock.method(Date, "now", () => Date.parse("2026-01-03T00:00:10Z"));
      const variants = ["Concurrentperson@Example.TEST", "concurrentperson@example.test", "CONCURRENTPERSON@example.test"];
      // Await every HTTP response before counting, so the assertion observes the completed race.
      const responses = await Promise.all(variants.map((contactEmail, i) =>
        request({ ...data, contactEmail }, `192.0.2.${50 + i}`)));
      const bodies = [];
      for (const response of responses) bodies.push(await checkResponse(response, 200, 8));
      assert.deepEqual(bodies, [accepted, accepted, accepted]);
      assert.equal(await strapi.db.query("api::lms-enrolment.lms-enrolment").count({
        where: { contactEmail: "concurrentperson@example.test", campus: { documentId: campus.documentId } },
      }), 1);
    });
    await t.test("ordinary document creation still refuses an APPROVED lead without side effects", async () => {
      await assert.rejects(strapi.documents("api::lms-enrolment.lms-enrolment").create({
        data: { ...refusedData, enrolmentStatus: "APPROVED" },
      }), /LMS_ENROLMENT_TRANSITION_FORBIDDEN/);
      await unchanged(8);
    });
    // lms-phase-15-enrolment-duplicate-rule (option A): the key is learner name + contact email per campus (LUAT-003).
    const leadsFor = (contactEmail: string) => strapi.db.query("api::lms-enrolment.lms-enrolment").findMany({
      where: { contactEmail, campus: { documentId: campus.documentId } }, orderBy: { firstName: "asc" },
    }) as Promise<{ firstName: string; lastName: string }[]>;
    await t.test("two siblings sharing one family email each keep their own pending lead", async subtest => {
      subtest.mock.method(Date, "now", () => Date.parse("2026-01-04T00:00:00Z"));
      const family = { ...data, lastName: "Lindqvistfamily", contactEmail: "Lindqvistfamily@Example.TEST" };
      assert.equal(await submit({ ...family, firstName: "Oscarsibling" }, 200, 9, "192.0.2.60"), accepted);
      assert.equal(await submit({ ...family, firstName: "Freyasibling" }, 200, 10, "192.0.2.61"), accepted);
      // A repeat of the same child, in another case and spacing, stays one lead.
      assert.equal(await submit({ ...family, firstName: "  FREYASIBLING ", lastName: " lindqvistfamily  " }, 200, 10, "192.0.2.62"), accepted);
      assert.deepEqual((await leadsFor("lindqvistfamily@example.test")).map(lead => [lead.firstName, lead.lastName]),
        [["Freyasibling", "Lindqvistfamily"], ["Oscarsibling", "Lindqvistfamily"]]);
    });
    await t.test("concurrent siblings and a concurrent repeat create exactly one lead per learner", async subtest => {
      subtest.mock.method(Date, "now", () => Date.parse("2026-01-05T00:00:00Z"));
      const family = { ...data, lastName: "Racefamily", contactEmail: "racefamily@example.test" };
      const responses = await Promise.all([["Adasibling", 70], ["Adasibling", 71], ["Bensibling", 72]].map(([firstName, ip]) =>
        request({ ...family, firstName }, `192.0.2.${ip}`)));
      for (const response of responses) assert.equal(await checkResponse(response, 200, 12), accepted);
      assert.deepEqual((await leadsFor("racefamily@example.test")).map(lead => lead.firstName), ["Adasibling", "Bensibling"]);
    });
  } finally { await runtime.close(); }
});

test("retired approval/password routes refuse even a platform superuser session and stale stored permission", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("retired_enrolment");
  try {
    const { strapi } = runtime;
    const action = "admin::lms.enrolment.approve";
    assert.equal(strapi.service("admin::permission").actionProvider.has(action), false);
    const role = await strapi.db.query("admin::role").findOne({ where: { code: "strapi-super-admin" } });
    assert.ok(role);
    const permission = await strapi.db.query("admin::permission").create({ data: {
      action, role: role.id, conditions: [], properties: {}, actionParameters: {},
    } });
    const admin = await strapi.db.query("admin::user").create({ data: {
      firstname: "Retirement", lastname: "Operator", email: "retirement@example.test", isActive: true, roles: [role.id],
    } });
    const session = await strapi.sessionManager("admin").generateRefreshToken(String(admin.id), "retirement", { type: "session" });
    const access = await strapi.sessionManager("admin").generateAccessToken(session.token);
    assert.ok("token" in access);
    const lead = await strapi.documents("api::lms-enrolment.lms-enrolment").create({ data: {
      firstName: "Pending", lastName: "Retirement", contactEmail: "retirement-learner@example.test", enrolmentStatus: "PENDING",
    } });
    const before = await Promise.all(["api::idambox-user.idambox-user", "api::lms-event-log.lms-event-log"].map(uid => strapi.db.query(uid as UID.ContentType).count({})));
    const student = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"));
    for (const bearer of [undefined, student, access.token]) for (const prefix of ["", "/api"]) {
      for (const suffix of ["approve", "password-setup"]) {
        const response = await runtime.request(`${prefix}/lms/enrolments/${lead.documentId}/${suffix}`, {
          method: "POST", headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
          body: JSON.stringify({ data: {} }),
        });
        assert.ok([404, 405].includes(response.status), `${prefix}/${suffix}: ${response.status} ${await response.text()}`);
      }
    }
    for (const data of [{ enrolmentStatus: "APPROVED" }, { lifecycleStatus: "WAITLIST" }, { provisionedUser: { connect: ["z".repeat(24)] } }]) {
      const response = await runtime.request(`/content-manager/collection-types/api::lms-enrolment.lms-enrolment/${lead.documentId}`, {
        method: "PUT", headers: { "content-type": "application/json", authorization: `Bearer ${access.token}` }, body: JSON.stringify(data),
      });
      assert.equal(response.status, 400, await response.text());
    }
    assert.deepEqual(await Promise.all(["api::idambox-user.idambox-user", "api::lms-event-log.lms-event-log"].map(uid => strapi.db.query(uid as UID.ContentType).count({}))), before);
    const saved = await strapi.documents("api::lms-enrolment.lms-enrolment").findOne({ documentId: lead.documentId, populate: ["provisionedUser"] });
    assert.equal(saved?.enrolmentStatus, "PENDING"); assert.equal(saved?.provisionedUser, null);
    await strapi.service("admin::permission").cleanPermissionsInDatabase();
    assert.equal(await strapi.db.query("admin::permission").count({ where: { id: permission.id } }), 0);
    assert.ok(strapi.service("admin::permission").actionProvider.has("admin::lms.online-test.author"));
  } finally { await runtime.close(); }
});
