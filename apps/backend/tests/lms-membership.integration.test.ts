import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { approvedMembership, bootLmsEndpointRuntime, lmsSideEffectCounts } from "./helpers/lms-endpoint-runtime";

const USER = "api::idambox-user.idambox-user", CLASS = "api::lms-class.lms-class";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("membership HTTP matrix: self boolean, separate classes, Tutor enrolment and exact refusal boundaries", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_membership");
  try {
    const { strapi } = runtime;
    const find = async (uid: string, where: Record<string, unknown>) => {
      const row = await strapi.db.query(uid as never).findOne({ where }) as Row | null;
      assert.ok(row); return row;
    };
    const students = await Promise.all(["lms.student.one@idambox.com", "lms.student.two@idambox.com"].map(email => find(USER, { email })));
    const tutor = await find(USER, { email: "lms.tutor@idambox.com" });
    const dual = await find(USER, { email: "lms.tutor.analyst@idambox.com" });
    const classA = await find(CLASS, { className: "LMS Development Class A" });
    const classB = await find(CLASS, { className: "LMS Development Class B" });
    assert.notEqual(classA.documentId, classB.documentId);
    const updateClass = (documentId: string, data: Record<string, unknown>) => seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId, data }));
    await updateClass(classA.documentId, { students: [students[0].documentId], tutors: [tutor.documentId] });
    await updateClass(classB.documentId, { students: [students[1].documentId] });
    const one = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"));
    const two = await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"));
    const tutorToken = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"));
    const dualSubject = await runtime.subjectFor("lms.tutor.analyst@idambox.com");
    const dualToken = await runtime.token(dualSubject);
    const noEnrolment = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    const call = (token?: string, suffix = "", headers: Record<string, string> = {}) => runtime.request(approvedMembership.wirePath + suffix,
      { headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
    const success = async (token: string, value: boolean) => {
      const before = await lmsSideEffectCounts(runtime);
      const response = await call(token);
      assert.equal(response.status, 200, await response.clone().text());
      assert.deepEqual(await response.json(), { data: { hasStudentEnrolment: value } });
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      assert.deepEqual(await lmsSideEffectCounts(runtime), before);
    };
    const refuse = async (response: Response, status: number) => {
      const body = await response.text();
      assert.equal(response.status, status, body);
      const value = JSON.parse(body) as { data?: unknown; error?: unknown };
      assert.equal(value.data ?? null, null);
      assert.ok(value.error);
      for (const person of [...students, tutor, dual]) assert.equal(body.includes(person.documentId), false);
      assert.equal(body.includes("hasStudentEnrolment"), false);
    };
    await t.test("Students in separate classes each read only their boolean", async () => { await success(one, true); await success(two, true); });
    await t.test("Tutor classes alone and an active no-enrolment caller are false", async () => {
      await success(tutorToken, false); await success(noEnrolment, false); await success(dualToken, false);
    });
    await t.test("an enrolled Tutor and enrolled dual-application caller are true", async () => {
      // A person cannot be a Student and a Tutor of one class, so Class B drops its seeded tutors first.
      await updateClass(classB.documentId, { tutors: [], students: [students[1].documentId, tutor.documentId, dual.documentId] });
      await success(tutorToken, true); await success(dualToken, true);
    });
    await t.test("anonymous, cross-application, malformed, expired and service credentials refuse", async () => {
      await refuse(await call(), 401);
      const corrupted = one.split(".");
      corrupted[2] = (corrupted[2][0] === "a" ? "b" : "a") + corrupted[2].slice(1);
      for (const token of [await runtime.token(dualSubject, "csrm"), corrupted.join("."),
        await runtime.token(dualSubject, "lms", { exp: 1 }), await runtime.token(dualSubject, "lms", { azp: "unknown-client" }), "scim-source-token"]) {
        await refuse(await call(token), 403);
      }
    });
    await t.test("caller-supplied selectors and body are refused without writes", async () => {
      const before = await lmsSideEffectCounts(runtime);
      for (const suffix of [`?userId=${students[1].documentId}`, "?populate=*", "?user=x&user=y"]) await refuse(await call(one, suffix), 400);
      // Fetch forbids GET bodies; node:http sends this actual body on the loopback test server.
      const { request } = await import("node:http");
      const response = await new Promise<Response>((resolve, reject) => {
        const req = request(runtime.baseUrl + approvedMembership.wirePath, { method: "GET", headers: {
          authorization: `Bearer ${one}`, "content-type": "application/json", "content-length": "2",
        } }, res => {
          const chunks: Buffer[] = [];
          res.on("data", chunk => chunks.push(Buffer.from(chunk)));
          res.on("end", () => resolve(new Response(Buffer.concat(chunks), { status: res.statusCode! })));
        });
        req.on("error", reject); req.end("{}");
      });
      await refuse(response, 400);
      assert.deepEqual(await lmsSideEffectCounts(runtime), before);
    });
    await t.test("inactive and application-disabled admission precedes membership output", async () => {
      await strapi.documents(USER).update({ documentId: students[0].documentId, data: { accountStatus: "inactive" } });
      await refuse(await call(one), 403);
      await strapi.documents(USER).update({ documentId: students[0].documentId, data: { accountStatus: "active" } });
      const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
      try { process.env.IDAMBOX_APP_LMS_ENABLED = "false"; await refuse(await call(one), 403); }
      finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
    });
    await t.test("a membership service failure returns safe unavailability", async () => {
      const membership = require(path.join(strapi.dirs.dist.root, "src/lms/scope/membership.js")) as typeof import("../src/lms/scope/membership");
      const mocked = t.mock.method(membership, "resolveLmsMembership", async () => { throw new Error("private database detail"); });
      try { const response = await call(one); assert.equal((await response.clone().text()).includes("private database detail"), false); await refuse(response, 503); }
      finally { mocked.mock.restore(); }
    });
  } finally { await runtime.close(); }
});

test("membership refuses when LMS grants have not been seeded", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("lms_membership_no_seed", { IDAMBOX_SEED_LMS: "false" });
  try {
    const token = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    const response = await runtime.request(approvedMembership.wirePath, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(response.status, 403);
    assert.equal((await response.text()).includes("hasStudentEnrolment"), false);
  } finally { await runtime.close(); }
});
