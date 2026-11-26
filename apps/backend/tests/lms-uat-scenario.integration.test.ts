import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const TEST = "api::lms-online-test.lms-online-test";
const CAMPUS = "api::lms-campus.lms-campus";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
const CLASS = "api::lms-class.lms-class";
const ANNOUNCEMENT = "api::lms-announcement.lms-announcement";
const MATERIAL = "api::lms-material.lms-material";
type Row = { id: number; documentId: string; [key: string]: unknown };

bothEngines("the opt-in UAT scenario is complete for the Tutor journey and created once", async (dialect) => {
  // Local private storage, so the seeded PDF material is stored and downloadable as on the showcase stack.
  const media = await mkdtemp(path.join(process.cwd(), ".tmp/lms-uat-media-"));
  const runtime = await bootLmsEndpointRuntime("lms_uat_scenario", { IDAMBOX_SEED_LMS_UAT: "true",
    IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: media }, { dialect });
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
    // lms-class-campus: Class A sits at North and Class B at South, and North's public class list shows Class A.
    const linked = async (className: string) => (await host.db.query(CLASS).findOne({ where: { className }, populate: { campus: true } }) as Row | null)?.campus as Row | null;
    assert.equal((await linked("LMS Development Class A"))?.code, "UAT-NORTH");
    assert.equal((await linked("LMS Development Class B"))?.code, "UAT-SOUTH");
    const northId = (await host.db.query(CAMPUS).findOne({ where: { code: "UAT-NORTH" } }) as Row).documentId;
    const northClasses = await runtime.request(`/api/v1/lms/public/classes?campus=${northId}`);
    assert.equal(northClasses.status, 200);
    assert.ok(((await northClasses.json()) as { data: { className: string }[] }).data.some(row => row.className === "LMS Development Class A"));
    // Class A content: lms.student.one sees the announcement and the PDF material, and downloads the PDF bytes.
    const content = require(path.join(host.dirs.dist.root, "src/bootstrap/seed-lms-uat-class-content.js")) as typeof import("../src/bootstrap/seed-lms-uat-class-content");
    const studentToken = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const asStudent = (url: string) => runtime.request(url, { headers: { authorization: `Bearer ${studentToken}` } });
    const notices = await asStudent("/api/v1/lms/announcements?pageSize=100");
    assert.equal(notices.status, 200);
    const notice = ((await notices.json()) as { data: Row[] }).data.find(row => row.title === content.LMS_UAT_ANNOUNCEMENT.title);
    assert.ok(notice);
    assert.equal(notice.targetAudience, "ALL");
    const materials = await asStudent("/api/v1/lms/materials?pageSize=100");
    assert.equal(materials.status, 200);
    const material = ((await materials.json()) as { data: Row[] }).data.find(row => row.title === content.LMS_UAT_MATERIAL.title);
    assert.ok(material);
    const pdf = material.pdf as { name: string; mime: string; downloadUrl: string };
    assert.equal(pdf.name, content.LMS_UAT_MATERIAL.fileName);
    assert.equal(pdf.mime, "application/pdf");
    const download = await asStudent(pdf.downloadUrl);
    assert.equal(download.status, 200);
    assert.equal(download.headers.get("content-type"), "application/pdf");
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), content.buildLmsUatGuidePdf());
    // A second run (as on the next boot) creates nothing and makes no link.
    const counts = async () => Promise.all([HOMEWORK, SUBMISSION, TEST, CAMPUS, ENROLMENT, ANNOUNCEMENT, MATERIAL, "plugin::upload.file"].map(uid => host.db.query(uid).count({})));
    const before = await counts();
    assert.equal(await seed.seedLmsUatScenario(host as Core.Strapi, { ...process.env, IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true", NODE_ENV: "development" }), false);
    assert.deepEqual(await counts(), before);
    assert.equal((await seed.seedLmsUatEnrolment(host as Core.Strapi)).links, 0);
    // A class already at another campus keeps that link.
    const southId = (await host.db.query(CAMPUS).findOne({ where: { code: "UAT-SOUTH" } }) as Row).documentId;
    const classA = await host.db.query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    await (host.documents(CLASS as never) as unknown as { update: (input: unknown) => Promise<unknown> }).update({ documentId: classA.documentId, data: { campus: southId } });
    assert.equal((await seed.seedLmsUatEnrolment(host as Core.Strapi)).links, 0);
    assert.equal((await linked("LMS Development Class A"))?.code, "UAT-SOUTH");
  } finally { await runtime.close(); await rm(media, { recursive: true, force: true }); }
});

bothEngines("without the UAT seed no class is linked to a campus", async (dialect) => {
  const runtime = await bootLmsEndpointRuntime("lms_uat_absent", { IDAMBOX_SEED_LMS_UAT: "false", IDAMBOX_SEED_CSRM: "false" }, { dialect });
  try {
    assert.equal(await runtime.strapi.db.query(CLASS).count({ where: { campus: { id: { $notNull: true } } } }), 0);
  } finally { await runtime.close(); }
});
