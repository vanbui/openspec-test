import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema, lmsSideEffectCounts } from "./helpers/lms-endpoint-runtime";

const ENROLMENT = "api::lms-enrolment.lms-enrolment";
type Page = { data: { documentId: string; lastName: string; campus: { documentId: string }; lifecycleStatus: string | null; lmsClass: { documentId: string } | null; academicPeriod: { documentId: string } | null; contactPending: boolean }[]; pagination: { total: number; pageSize: number; hasMore: boolean } };
const ROUTE = "/api/v1/lms/admin/enrolments";

test("Administrator enrolment tracer: signed admission, both campuses, safe filtered counts/pages and refusals", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("admin_enrolments");
  const { strapi } = runtime;
  try {
    const query = (uid: string) => strapi.db.query(uid as never);
    const create = (uid: string, data: Record<string, unknown>) => strapi.documents(uid as never).create({ data } as never) as unknown as Promise<{ id: number; documentId: string }>;
    const classA = await query("api::lms-class.lms-class").findOne({ where: { className: "LMS Development Class A" } });
    const child = await query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } });
    assert.ok(classA && child);
    const actors = await createAdminMatrixActors(runtime, { classId: classA.documentId, childId: child.documentId });
    const campusA = await create("api::lms-campus.lms-campus", { name: "Tracer campus A", code: "TRACERA" });
    const campusB = await create("api::lms-campus.lms-campus", { name: "Tracer campus B", code: "TRACERB" });
    const secrets = ["secret-contact@example.test", "secret-phone", "secret-guardian", "secret-school"];
    const rows: { id: number; documentId: string }[] = [];
    const decided: { id: number; status: string }[] = [];
    for (const [name, campus, status] of [["Alpha", campusA, "PENDING"], ["Beta", campusB, "PENDING"], ["Gamma", campusB, "REJECTED"]] as const) {
      const row = await create(ENROLMENT, { firstName: "Tracerqueue", lastName: name, campus: campus.documentId, enrolmentStatus: "PENDING",
        contactEmail: secrets[0], contactPhone: secrets[1], guardianName: secrets[2], daySchool: secrets[3], dateOfBirth: "2015-01-01" });
      rows.push(row);
      if (status !== "PENDING") decided.push({ id: row.id, status });
    }
    // Equal timestamps prove the documentId tie-break independently of insertion timing.
    for (const row of rows) await query(ENROLMENT).update({ where: { id: row.id }, data: { createdAt: "2026-12-01T00:00:00.000Z" } });
    // Status changes only through the approval action, which the enrolment guards enforce at both write boundaries;
    // this read-only fixture records the decided row below them.
    const meta = strapi.db.metadata.get(ENROLMENT as never) as unknown as { tableName: string; attributes: Record<string, { columnName?: string }> };
    for (const row of decided) {
      await strapi.db.connection(meta.tableName).where({ id: row.id }).update({ [meta.attributes.enrolmentStatus.columnName ?? "enrolment_status"]: row.status });
    }
    const headers = (bearer: string) => ({ authorization: `Bearer ${bearer}` });
    const get = (suffix: string, bearer = actors.tokens.administratorOne) => runtime.request(`${ROUTE}${suffix}`, { headers: headers(bearer) });
    const schema = JSON.parse(require("node:fs").readFileSync(path.resolve(__dirname, "../../../../../docs/references/specification.json"), "utf8"));
    const responseSchema = schema.paths["/v1/lms/admin/enrolments"].get.responses["200"].content["application/json"].schema;
    const before = await lmsSideEffectCounts(runtime);
    for (const bearer of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      const response = await get("?q=tracerQUEUE", bearer);
      assert.equal(response.status, 200, await response.clone().text());
      assert.match(response.headers.get("cache-control") ?? "", /(?:^|[ ,])no-store(?:$|[ ,])/);
      const value = await response.json() as Page;
      assertLmsWireSchema(responseSchema, value);
      assert.equal(value.pagination.total, 3);
      assert.equal(value.pagination.pageSize, 25);
      assert.deepEqual(value.data.map((row: { documentId: string }) => row.documentId), rows.map(row => row.documentId).sort().reverse());
      assert.deepEqual(new Set(value.data.map((row: { campus: { documentId: string } }) => row.campus.documentId)), new Set([campusA.documentId, campusB.documentId]));
      for (const secret of secrets) assert.equal(JSON.stringify(value).includes(secret), false);
      for (const row of value.data) {
        assert.equal(row.lifecycleStatus, null); assert.equal(row.lmsClass, null); assert.equal(row.academicPeriod, null);
        assert.equal(row.contactPending, false);
      }
    }
    await t.test("filters precede count and pagination", async () => {
      const suffix = `?q=Tracerqueue&status=PENDING&campusId=${campusB.documentId}&pageSize=1`;
      const value = await (await get(suffix)).json() as Page;
      assert.equal(value.pagination.total, 1); assert.equal(value.data[0].lastName, "Beta"); assert.equal(value.pagination.hasMore, false);
      const first = await (await get("?q=Tracerqueue&pageSize=1")).json() as Page;
      const second = await (await get("?q=Tracerqueue&pageSize=1&page=2")).json() as Page;
      assert.equal(first.pagination.total, 3); assert.equal(first.pagination.hasMore, true);
      assert.notEqual(first.data[0].documentId, second.data[0].documentId);
      const empty = await (await get("?q=Tracerqueue&page=100000&pageSize=100")).json() as Page;
      assert.deepEqual(empty.data, []); assert.equal(empty.pagination.total, 3); assert.equal(empty.pagination.hasMore, false);
    });
    await t.test("strict query and foreign references", async () => {
      for (const suffix of ["?page=0", "?page=100001", "?pageSize=101", "?page=1&page=2", "?q=" + "a".repeat(121),
        "?populate=*", "?status=ENROLLED", "?campusId=1", "?contactPending=1", "?contactPending[eq]=true"]) {
        assert.equal((await get(suffix)).status, 400, suffix);
      }
      for (const key of ["campusId", "classId", "academicPeriodId"]) {
        const response = await get(`?${key}=${"z".repeat(24)}`); assert.equal(response.status, 404);
        assert.equal(((await response.json()) as { error: { message: string } }).error.message, "LMS record was not found.");
      }
      assert.equal((await get(`?campusId=${classA.documentId}`)).status, 404, "wrong reference type");
      assert.equal((await get(`?classId=${classA.documentId}`)).status, 200);
      for (const suffix of ["?lifecycleStatus=APPLICANT", "?contactPending=true", "?contactPending=false", `?academicPeriodId=${(await query("api::lms-academic-period.lms-academic-period").findOne({where: {}})).documentId}`]) {
        assert.equal((await get(suffix)).status, 200, suffix);
      }
    });
    await t.test("installed lifecycle, class, period and contact filters select persisted rows before count/page", async () => {
      // Read fixtures below mutation guards; no unserved lifecycle operation or provisioning path is simulated.
      const placedClass = await query("api::lms-class.lms-class").findOne({ where: { id: classA.id }, populate: ["academicPeriod", "subjectLevel"] });
      assert.ok(placedClass?.academicPeriod && placedClass.subjectLevel);
      await seedMemberships(strapi, () => strapi.documents("api::lms-class.lms-class").update({ documentId: classA.documentId, data: { campus: campusB.documentId } } as never));
      const column = (field: string) => { const name = meta.attributes[field].columnName; assert.ok(name); return name; };
      await strapi.db.connection(meta.tableName).where({ id: rows[0].id }).update({ [column("lifecycleStatus")]: "APPLICANT", [column("pendingContacts")]: JSON.stringify([{
        decisionEventId: "d".repeat(24), action: "ENROLMENT_APPROVED", createdAt: "2026-12-01T00:00:00.000Z", summary: "Contact needed", reason: secrets[2], recipient: { name: "Family", phone: secrets[1], email: secrets[0] },
      }]) });
      await strapi.db.connection(meta.tableName).where({ id: rows[1].id }).update({ [column("enrolmentStatus")]: "APPROVED", [column("lifecycleStatus")]: "ENROLLED", [column("lifecycleChangedAt")]: "2026-12-01T00:00:00.000Z" });
      const relations = strapi.db.metadata.get(ENROLMENT as never).attributes as unknown as Record<string, { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }>;
      for (const [field, id] of [["lmsClass", placedClass.id], ["academicPeriod", placedClass.academicPeriod.id], ["subjectLevel", placedClass.subjectLevel.id], ["provisionedUser", child.id]] as const) {
        const join = relations[field].joinTable;
        await strapi.db.connection(join.name).insert({ [join.joinColumn.name]: rows[1].id, [join.inverseJoinColumn.name]: id });
      }
      for (const [suffix, expected] of [["?lifecycleStatus=APPLICANT", rows[0]], ["?contactPending=true", rows[0]], [`?classId=${classA.documentId}`, rows[1]], [`?academicPeriodId=${placedClass.academicPeriod.documentId}`, rows[1]]] as const) {
        const response = await get(suffix); assert.equal(response.status, 200);
        const value = await response.json() as Page;
        assertLmsWireSchema(responseSchema, value);
        assert.equal(value.pagination.total, 1, suffix);
        assert.deepEqual(value.data.map(row => row.documentId), [expected.documentId], suffix);
        for (const secret of secrets) assert.equal(JSON.stringify(value).includes(secret), false);
      }
      const without = await (await get("?contactPending=false")).json() as Page;
      assert.equal(without.pagination.total, 2);
      assert.equal(without.data.some(row => row.documentId === rows[0].documentId), false);
    });
    await t.test("denied actors, early failures and no-store", async () => {
      const student = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"));
      const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"));
      for (const [bearer, expected] of [["", 401], [student, 403], [tutor, 403], [actors.tokens.parentOnly, 403],
        [actors.tokens.copiedAdmin, 403], [actors.tokens.sourcePrincipal, 403], [actors.tokens.administratorCsrm, 403]] as const) {
        const response = await runtime.request(ROUTE, bearer ? { headers: headers(bearer) } : {});
        assert.equal(response.status, expected, await response.clone().text());
        assert.match(response.headers.get("cache-control") ?? "", /no-store/);
        const text = await response.text(); for (const secret of [...secrets, ...rows.map(row => row.documentId)]) assert.equal(text.includes(secret), false);
      }
      const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
      try {
        process.env.IDAMBOX_APP_LMS_ENABLED = "false";
        const response = await get(""); assert.equal(response.status, 403); assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
      // Exact Role with the operation revoked refuses rather than returning an empty collection.
      await strapi.documents("api::role.role").update({ documentId: actors.admin.documentId, data: { functions: [] } } as never);
      const response = await get(""); assert.equal(response.status, 403); assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    });
    const after = await lmsSideEffectCounts(runtime);
    assert.deepEqual(after, before, "collection and refusals create no domain or audit rows");
  } finally { await runtime.close(); }
});
