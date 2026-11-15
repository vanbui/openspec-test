import assert from "node:assert/strict";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const TEST = "api::lms-online-test.lms-online-test";
const CAMPUS = "api::lms-campus.lms-campus";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
type Row = { id: number; documentId: string; [key: string]: unknown };

bothEngines("the opt-in UAT scenario is complete for the Tutor journey and created once", async (dialect) => {
  const runtime = await bootLmsEndpointRuntime("lms_uat_scenario", { IDAMBOX_SEED_LMS_UAT: "true" }, { dialect });
  try {
    const host = runtime.strapi;
    const seed = require(path.join(host.dirs.dist.root, "src/bootstrap/seed-lms-uat-writing.js")) as typeof import("../src/bootstrap/seed-lms-uat-writing");
    const homework = await host.db.query(HOMEWORK).findOne({ where: { title: seed.LMS_UAT_HOMEWORK_TITLE }, populate: { criteria: { populate: { tiers: true } } } }) as Row | null;
    assert.ok(homework);
    assert.equal(homework.writingType, "narrative");
    assert.equal((homework.criteria as Row[]).length, 2);
    const submission = await host.db.query(SUBMISSION).findOne({ where: { writingHomework: { id: homework.id } }, populate: { student: true } }) as Row | null;
    assert.ok(submission);
    assert.equal((submission.student as Row).email, "lms.student.one@idambox.com");
    assert.equal(submission.submissionStatus, "SUBMITTED");
    const token = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    // It is in the Tutor's awaiting-marking queue, and a real feedback request is accepted (complete prerequisites).
    const queue = await runtime.request("/api/v1/lms/writing_submissions?queue=awaiting-marking&pageSize=100", { headers: { authorization: `Bearer ${token}` } });
    assert.equal(queue.status, 200);
    assert.ok(((await queue.json()) as { data: Row[] }).data.some(row => row.documentId === submission.documentId));
    const request = await runtime.request(`/api/v1/lms/writing_submissions/${submission.documentId}/ai_feedback_jobs`, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ data: {} }) });
    assert.equal(request.status, 202, await request.clone().text());
    assert.equal(await host.db.query(TEST).count({ where: { title: { $startsWith: "UAT " } } }), 2);
    // Enrolment UAT data: both campuses are publicly selectable and one pending lead waits at the first.
    const campuses = await runtime.request("/api/v1/lms/public/campuses");
    assert.equal(campuses.status, 200);
    const listed = ((await campuses.json()) as { data: { documentId: string; name: string }[] }).data.map(row => row.name);
    for (const campus of seed.LMS_UAT_CAMPUSES) assert.ok(listed.includes(campus.name), campus.name);
    const lead = await host.db.query(ENROLMENT).findOne({ where: { contactEmail: seed.LMS_UAT_ENROLMENT_LEAD.contactEmail }, populate: { campus: true } }) as Row | null;
    assert.ok(lead);
    assert.equal(lead.enrolmentStatus, "PENDING");
    assert.equal((lead.campus as Row).code, seed.LMS_UAT_CAMPUSES[0]!.code);
    // A second run (as on the next boot) creates nothing.
    const counts = async () => Promise.all([HOMEWORK, SUBMISSION, TEST, CAMPUS, ENROLMENT].map(uid => host.db.query(uid).count({})));
    const before = await counts();
    assert.equal(await seed.seedLmsUatScenario(host as Core.Strapi, { ...process.env, IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true", NODE_ENV: "development" }), false);
    assert.deepEqual(await counts(), before);
  } finally { await runtime.close(); }
});
