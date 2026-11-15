import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const ANNOUNCEMENT = "api::lms-announcement.lms-announcement";
const MATERIAL = "api::lms-material.lms-material";
const RECORDING = "api::lms-class-recording.lms-class-recording";
const HOMEWORK_VIDEO = "api::lms-homework-video.lms-homework-video";

// The runtime boundary deliberately receives malformed and relation-delta inputs too.
type Row = { id?: number; documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
  findOne: (input: { documentId: string; populate?: Record<string, boolean> }) => Promise<Row | null>;
};
type UploadPlugin = {
  provider: { isPrivate: () => boolean };
  service: (name: "upload") => { upload: (input: { data: Record<string, unknown>; files: Record<string, unknown> }) => Promise<Row[]> };
};

export function hasCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(`^${code}:`));
    assert.equal((error as Error & { details: { code: string } }).details.code, code);
    return true;
  };
}

const ids = (value: unknown) => (value as Row[] | undefined ?? []).map((row) => row.documentId).sort();

for (const enabled of ["true", "false"]) {
  bothEngines(`class content with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_content", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    const fixtures = mkdtempSync(path.join(__dirname, "..", "..", "lms-content-fixture-"));
    try {
      const strapi = booted.strapi;
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
      const subject = await docs(SUBJECT).create({ data: { name: "Maths" } });
      const level = await docs(LEVEL).create({ data: { name: "Grade 3", value: 3 } });
      const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
      const period = await docs(ACADEMIC_PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 1 } });
      const newClass = (className: string) => docs(CLASS).create({ data: { className, subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId } });
      const classA = await newClass("Maths 3A");
      const classB = await newClass("Maths 3B");
      const lesson = await docs(MODULE).create({ data: { title: "Week 1", orderIndex: 1, lmsClass: classA.documentId } });

      await t.test("registers announcements and materials whatever IDAMBOX_APP_LMS_ENABLED says", () => {
        assert.equal(process.env.IDAMBOX_APP_LMS_ENABLED, enabled);
        for (const [uid, table] of [[ANNOUNCEMENT, "lms_announcements"], [MATERIAL, "lms_materials"]] as const) {
          assert.equal(strapi.contentTypes[uid as never]?.["collectionName" as never], table);
          assert.equal(strapi.db.metadata.get(uid as never).tableName, table);
        }
      });

      await t.test("an announcement on two classes reads back from both class sides", async () => {
        const row = await docs(ANNOUNCEMENT).create({ data: {
          title: "Welcome", body: "Hello", targetAudience: "ALL", classes: [classA.documentId, { documentId: classB.documentId }],
        } });
        for (const lmsClass of [classA, classB]) {
          const stored = await docs(CLASS).findOne({ documentId: lmsClass.documentId, populate: { announcements: true } });
          assert.deepEqual(ids(stored?.announcements), [row.documentId]);
        }
      });

      await t.test("a material keeps its private uploaded file", async () => {
        const upload = strapi.plugin("upload") as unknown as UploadPlugin;
        assert.equal(upload.provider.isPrivate(), true);
        const filepath = path.join(fixtures, "worksheet.pdf");
        writeFileSync(filepath, "%PDF-1.4\n%fixture\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n");
        const [file] = await upload.service("upload").upload({ data: {}, files: {
          filepath, originalFilename: "worksheet.pdf", mimetype: "application/pdf", size: statSync(filepath).size,
        } });
        const row = await docs(MATERIAL).create({ data: { title: "Worksheet", pdf: file.id, module: lesson.documentId } });
        const stored = await docs(MATERIAL).findOne({ documentId: row.documentId, populate: { pdf: true, module: true } });
        assert.equal((stored?.pdf as Row).id, file.id);
        assert.equal((stored?.module as Row).documentId, lesson.documentId);
        const fromModule = await docs(MODULE).findOne({ documentId: lesson.documentId, populate: { materials: true } });
        assert.deepEqual(ids(fromModule?.materials), [row.documentId]);
      });

      for (const [uid, table, inverse] of [
        [RECORDING, "lms_class_recordings", "classRecordings"], [HOMEWORK_VIDEO, "lms_homework_videos", "homeworkVideos"],
      ] as const) {
        await t.test(`${table} round-trips provider-neutral video metadata`, async () => {
          assert.equal(strapi.db.metadata.get(uid as never).tableName, table);
          const row = await docs(uid).create({ data: {
            title: "Lesson video", description: "Walkthrough", videoProviderId: "provider-123", videoEmbedUrl: "https://video.invalid/embed/123",
            videoThumbnailUrl: "https://video.invalid/thumb/123.jpg", videoDuration: 754, uploadDate: "2026-02-03T04:05:06.000Z",
            uploadStatus: "READY", module: lesson.documentId,
          } });
          const stored = await docs(uid).findOne({ documentId: row.documentId, populate: { module: true } });
          assert.equal(stored?.videoProviderId, "provider-123");
          assert.equal(stored?.videoDuration, 754);
          assert.equal(stored?.uploadStatus, "READY");
          assert.equal(new Date(stored?.uploadDate as string).toISOString(), "2026-02-03T04:05:06.000Z");
          assert.equal((stored?.module as Row).documentId, lesson.documentId);
          const fromModule = await docs(MODULE).findOne({ documentId: lesson.documentId, populate: { [inverse]: true } });
          assert.deepEqual(ids(fromModule?.[inverse]), [row.documentId]);
          await assert.rejects(docs(uid).update({ documentId: row.documentId, data: { uploadStatus: "COMPLETED" } }));
          assert.equal((await docs(uid).findOne({ documentId: row.documentId }))?.uploadStatus, "READY");
        });
      }

      await t.test("video types have no files beyond their content-type schema", () => {
        const reviewed: Record<string, string[]> = {
          "lms-class-recording": ["controllers", "controllers/playback.ts", "routes", "routes/playback.ts"],
          "lms-homework-video": [],
        };
        for (const [name, extra] of Object.entries(reviewed)) {
          const root = path.resolve(__dirname, "..", "..", "..", "src", "api", name);
          assert.deepEqual(readdirSync(root, { recursive: true }).map(String).map((entry) => entry.split("\\").join("/")).sort(),
            ["content-types", `content-types/${name}`, `content-types/${name}/schema.json`, ...extra].sort());
        }
      });
    } finally {
      try { await booted.close(); } finally { rmSync(fixtures, { recursive: true, force: true }); }
    }
  });
}
