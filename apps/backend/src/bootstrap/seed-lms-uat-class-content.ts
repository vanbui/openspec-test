import type { Core } from "@strapi/strapi";
import s3Provider from "@strapi/provider-upload-aws-s3";
import { readPrivateStorageConfig } from "../platform/files/config";
import { PRIVATE_READ_MAX_BYTES } from "../platform/files/send-stored-file";
import { createLocalPrivateObjectTransport, createPrivateFileStorage, type PrivateFileRepository, type PrivateObjectTransport } from "../platform/files/storage-port";

const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const ANNOUNCEMENT = "api::lms-announcement.lms-announcement";
const MATERIAL = "api::lms-material.lms-material";
const FILE = "plugin::upload.file";
type Row = { id: number; documentId: string; [attribute: string]: unknown };

export const LMS_UAT_ANNOUNCEMENT = Object.freeze({
  title: "Welcome to LMS Development Class A",
  body: "Welcome to Term 1! This term we are reading and writing narratives. Open the \"UAT reading guide\" in the "
    + "\"UAT writing and tests\" module before your first lesson, and submit your narrative homework by Friday.",
});
export const LMS_UAT_MATERIAL = Object.freeze({
  title: "UAT reading guide",
  description: "A one-page guide to planning a narrative: problem, events and ending.",
  fileName: "uat-reading-guide.pdf",
});

const GUIDE_LINES = [
  "LMS Development Class A - Reading guide",
  "",
  "Planning a narrative",
  "1. The problem: who is in the story and what goes wrong?",
  "2. The events: what happens first, next and then?",
  "3. The ending: how is the problem solved?",
  "",
  "Checklist before you submit",
  "- Every sentence starts with a capital letter and ends with a full stop.",
  "- Use interesting verbs and adjectives.",
  "- Read your story aloud once.",
];

/** A valid one-page PDF with the guide text in Helvetica; offsets are computed so any reader opens it. */
export function buildLmsUatGuidePdf(lines: readonly string[] = GUIDE_LINES): Buffer {
  const escape = (text: string) => text.replace(/[\\()]/g, (char) => `\\${char}`);
  const content = ["BT", "/F1 12 Tf", "16 TL", "72 760 Td",
    ...lines.flatMap((line, index) => [`${index === 0 ? "/F1 16 Tf " : index === 1 ? "/F1 12 Tf " : ""}(${escape(line)}) Tj`, "T*"]), "ET"].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => { offsets.push(Buffer.byteLength(pdf, "latin1")); pdf += `${index + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

/**
 * Store a PDF under the LMS private-storage namespace, the same key form GET /api/v1/lms/files/{fileId} reads, on
 * local disk or S3 as configured. Returns null when no private storage is configured.
 */
export async function storeLmsPdf(strapi: Core.Strapi, bytes: Buffer, fileName: string): Promise<Row | null> {
  const config = readPrivateStorageConfig(process.env, { appRoot: strapi.dirs.app.root, publicDirectory: strapi.dirs.static.public });
  if (!config) return null;
  const namespace = { expectedApplication: "lms" as const, kind: config.kind };
  const providerName = String(strapi.config.get("plugin::upload.provider") ?? "local");
  const transport = (): PrivateObjectTransport => {
    if (config.kind === "local") return createLocalPrivateObjectTransport(config.directory, namespace, PRIVATE_READ_MAX_BYTES);
    // As in the file route: the configured S3 credentials and encryption, with the LMS key and no legacy CSRM root.
    const options = strapi.config.get("plugin::upload.providerOptions") as Parameters<typeof s3Provider.init>[0];
    const provider = s3Provider.init({ ...options, baseUrl: undefined, rootPath: "" });
    return {
      put: async (record, _key, buffer) => { await provider.upload(Object.assign(record, { buffer }) as never); },
      remove: async (record) => { await provider.delete(record as never); },
      read: async () => { throw new Error("The seed never reads stored files."); },
    };
  };
  const storage = createPrivateFileStorage({ ...namespace, extensions: new Set([".pdf"]),
    files: () => strapi.db.query(FILE as never) as unknown as PrivateFileRepository, providerName: () => providerName, transport });
  const stored = await storage.put(bytes, { ext: ".pdf", mime: "application/pdf" });
  return await strapi.db.query(FILE as never).update({ where: { id: stored.fileId }, data: { name: fileName } }) as Row;
}

/**
 * Class A content UAT data: one announcement for students and tutors with no time window, and one PDF material in
 * the UAT module. Each is created once by title, so it also reaches databases seeded before it existed; the material
 * waits for the UAT module and for private storage.
 */
export async function seedLmsUatClassContent(strapi: Core.Strapi, moduleTitle: string): Promise<{ announcement: boolean; material: boolean }> {
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as { findOne: (input: Record<string, unknown>) => Promise<Row | null> };
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (input: { data: Record<string, unknown> }) => Promise<Row> };
  const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } });
  if (!classA) return { announcement: false, material: false };

  let announcement = false;
  if (!await query(ANNOUNCEMENT).findOne({ where: { title: LMS_UAT_ANNOUNCEMENT.title } })) {
    await docs(ANNOUNCEMENT).create({ data: { ...LMS_UAT_ANNOUNCEMENT, targetAudience: "ALL", classes: [classA.documentId] } });
    announcement = true;
  }

  let material = false;
  const module = await query(MODULE).findOne({ where: { title: moduleTitle, lmsClass: { id: classA.id } } });
  if (module && !await query(MATERIAL).findOne({ where: { title: LMS_UAT_MATERIAL.title, module: { id: module.id } } })) {
    const file = await storeLmsPdf(strapi, buildLmsUatGuidePdf(), LMS_UAT_MATERIAL.fileName);
    if (file) {
      await docs(MATERIAL).create({ data: { title: LMS_UAT_MATERIAL.title, description: LMS_UAT_MATERIAL.description, module: module.documentId, pdf: file.id } });
      material = true;
    } else {
      strapi.log.warn(`lms.uat_fixture: no private storage is configured (IDAMBOX_PRIVATE_STORAGE), so the "${LMS_UAT_MATERIAL.title}" PDF material was not created.`);
    }
  }
  if (announcement || material) strapi.log.info(`lms.uat_fixture: Class A content ready:`
    + `${announcement ? ` announcement "${LMS_UAT_ANNOUNCEMENT.title}"` : ""}${announcement && material ? " and" : ""}`
    + `${material ? ` PDF material "${LMS_UAT_MATERIAL.title}" in "${moduleTitle}"` : ""}.`);
  return { announcement, material };
}
