import type { Core } from "@strapi/strapi";
import s3Provider from "@strapi/provider-upload-aws-s3";
import { readPrivateStorageConfig } from "../../platform/files/config";
import { assertStorageKey } from "../../platform/files/namespace";
import { createLocalPrivateObjectTransport, createPrivateFileStorage, PrivateStorageError, type PrivateFileRepository } from "../../platform/files/storage-port";
import { createSignedPrivateReader, PRIVATE_READ_MAX_BYTES, sendStoredFile, type DownloadContext } from "../../platform/files/send-stored-file";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import type { GateState } from "../../platform/function-api-gate";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import type { LmsBranch, LmsScopeInput } from "../scope/predicates";
import { validateLmsInput } from "../http/schemas";

const FILE = "plugin::upload.file";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const DOCUMENT_ID = /^[a-z0-9]{24}$/;
type Row = { id: number; documentId: string; [key: string]: unknown };
const row = (value: unknown): Row | null => value && typeof value === "object"
  && DOCUMENT_ID.test(String((value as Row).documentId ?? "")) ? value as Row : null;

function testOwnerReadable(owner: Row, input: LmsScopeInput, branch: LmsBranch, classes: readonly string[]): boolean {
  const test = row(owner.onlineTest);
  if (!test || (owner.passage && row(row(owner.passage)?.onlineTest)?.documentId !== test.documentId)) return false;
  if (test.testType === "ENTRANCE") return !test.module && branch === "student" && input.membership.entranceTestIds.has(test.documentId);
  const module = row(test.module), lmsClass = row(module?.lmsClass);
  return test.testType === "MODULE" && !test.subjectLevel && !!module && !!lmsClass && classes.includes(lmsClass.documentId);
}

/**
 * Resolve persisted upload relations, with forward queries for component owners. The database resolves their join tables from Strapi metadata,
 * including question.options → lms.test-option.image; a component id is never a documentId or a direct owner.
 * Scope predicates are part of each query so any eligible owner of a shared upload can authorize it.
 */
export async function fileReadable(input: LmsScopeInput, branch: LmsBranch): Promise<boolean> {
  const fileId = input.params.fileId;
  if (!DOCUMENT_ID.test(fileId ?? "")) return false;
  const file = await input.reader.find(FILE, fileId, { related: true });
  if (!file || file.documentId !== fileId) return false;
  const classes = [...(branch === "student" ? input.membership.studentClassIds : input.membership.tutorClassIds)];
  const moduleOwners = ["api::lms-material.lms-material", "api::lms-class-recording.lms-class-recording",
    "api::lms-homework-video.lms-homework-video", "api::lms-writing-homework.lms-writing-homework"];
  const classUid = "api::lms-class.lms-class", announcementUid = "api::lms-announcement.lms-announcement";
  // `related` is read from the upload's stored morph relation, never from caller input. Re-read its owner and
  // complete parents. Components have numeric ids and cannot pass this document-owner path.
  for (const related of Array.isArray(file.related) ? file.related : []) {
    const linked = row(related), uid = typeof related?.__type === "string" ? related.__type : "";
    if (!linked || ![classUid, announcementUid, ...moduleOwners, QUESTION, PASSAGE].includes(uid)) continue;
    const owner = await input.reader.find(uid, linked.documentId, uid === classUid ? {} : uid === announcementUid
      ? { classes: true } : moduleOwners.includes(uid) ? { module: { populate: { lmsClass: true } } }
        : { onlineTest: { populate: { module: { populate: { lmsClass: true } }, subjectLevel: true } },
          ...(uid === QUESTION ? { passage: { populate: { onlineTest: true } } } : {}) });
    if (!owner || owner.documentId !== linked.documentId) continue;
    if (uid === classUid && classes.includes(owner.documentId)) return true;
    if (uid === announcementUid) {
      const start = owner.startDate == null ? -Infinity : Date.parse(String(owner.startDate));
      const end = owner.endDate == null ? Infinity : Date.parse(String(owner.endDate));
      if (["ALL", branch === "student" ? "STUDENTS" : "TUTORS"].includes(String(owner.targetAudience))
        && start <= input.now.getTime() && end >= input.now.getTime()
        && (Array.isArray(owner.classes) ? owner.classes : []).some((value) => classes.includes(row(value)?.documentId ?? ""))) return true;
    }
    if (moduleOwners.includes(uid)) {
      const module = row(owner.module), lmsClass = row(module?.lmsClass);
      if (module && lmsClass && classes.includes(lmsClass.documentId)) return true;
    }
    if ([QUESTION, PASSAGE].includes(uid) && testOwnerReadable(owner, input, branch, classes)) return true;
  }
  const media = { documentId: { $eq: fileId } };
  const classWhere = { documentId: { $in: classes } };
  if (await input.reader.findFirst("api::lms-class.lms-class", { ...classWhere, coverImage: media })) return true;
  const now = input.now.toISOString();
  if (await input.reader.findFirst("api::lms-announcement.lms-announcement", {
    image: media, classes: classWhere, targetAudience: { $in: ["ALL", branch === "student" ? "STUDENTS" : "TUTORS"] },
    $and: [{ $or: [{ startDate: { $null: true } }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: { $null: true } }, { endDate: { $gte: now } }] }],
  })) return true;
  for (const [uid, field] of [
    ["api::lms-material.lms-material", "pdf"], ["api::lms-class-recording.lms-class-recording", "videoFile"],
    ["api::lms-homework-video.lms-homework-video", "videoFile"], ["api::lms-writing-homework.lms-writing-homework", "promptImage"],
  ]) {
    const owner = await input.reader.findFirst(uid, { [field]: media, module: { lmsClass: classWhere } },
      { module: { populate: { lmsClass: true } } });
    const module = row(owner?.module), lmsClass = row(module?.lmsClass);
    if (owner && module && lmsClass && classes.includes(lmsClass.documentId)) return true;
  }
  const testScope = { $or: [
    { testType: "MODULE", subjectLevel: { $null: true }, module: { lmsClass: classWhere } },
    ...(branch === "student" ? [{ testType: "ENTRANCE", module: { $null: true },
      documentId: { $in: [...input.membership.entranceTestIds] } }] : []),
  ] };
  for (const [uid, field] of [[PASSAGE, "images"], [QUESTION, "images"], [QUESTION, "options"]]) {
    const owner = await input.reader.findFirst(uid, {
      [field]: field === "options" ? { image: media } : media, onlineTest: testScope,
    }, { onlineTest: { populate: { module: { populate: { lmsClass: true } }, subjectLevel: true } },
      ...(uid === QUESTION ? { passage: { populate: { onlineTest: true } } } : {}) });
    if (owner && testOwnerReadable(owner, input, branch, classes)) return true;
  }
  return false;
}

export type PrivateFileContext = DownloadContext & {
  state: GateState; params?: Record<string, unknown>; query?: unknown; querystring?: string; request?: { body?: unknown };
};
const fail = (status: number): never => {
  throw Object.assign(new Error(status === 503 ? "LMS file delivery failed." : "LMS file is not available."),
    { status, name: status === 503 ? "ServiceUnavailableError" : status === 404 ? "NotFoundError" : "ForbiddenError", expose: true });
};

/** Current admission and the complete owner chain precede even construction of the namespace-bound storage port. */
export async function servePrivateFile(host: Core.Strapi, ctx: PrivateFileContext): Promise<void> {
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) && !Object.keys(rawBody).length ? undefined : rawBody;
  const input = validateLmsInput("lms/get-file", { params, query: ctx.query, querystring: ctx.querystring, body });
  const admitted = lmsScopeDecision(ctx.state);
  if (admitted?.operation !== "GET:/api/v1/lms/files/{fileId}" || !admitted.projection) return fail(403);
  const fileId = (input.params as { fileId: string }).fileId;
  if (fileId !== admitted.params.fileId) return fail(403);
  const membership = await resolveLmsMembership(host, { documentId: admitted.projection.decision.callerDocumentId });
  const scopeInput = { membership, params: { fileId }, reader: strapiScopeReader(host), body: null, now: new Date() };
  let authorized = false;
  for (const branch of admitted.branches) if (await fileReadable(scopeInput, branch)) { authorized = true; break; }
  if (!authorized) return fail(403);
  const file = await host.db.query(FILE).findOne({ where: { documentId: fileId } }) as Row | null;
  if (!file) return fail(404);
  try {
    const config = readPrivateStorageConfig(process.env, { appRoot: host.dirs.app.root, publicDirectory: host.dirs.static.public });
    if (!config) return fail(503);
    const namespace = { expectedApplication: "lms" as const, kind: config.kind };
    assertStorageKey(namespace, file.hash, file.ext);
    if (typeof file.name !== "string" || typeof file.mime !== "string"
      || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(file.mime) || file.mime.length > 255) return fail(503);
    const providerName = String(host.config.get("plugin::upload.provider") ?? "local");
    if (providerName !== (config.kind === "local" ? "local" : "aws-s3")) return fail(503);
    const storage = createPrivateFileStorage({ ...namespace, extensions: new Set([String(file.ext)]),
      files: () => host.db.query(FILE) as PrivateFileRepository, providerName: () => providerName,
      transport: () => {
        if (config.kind === "local") return createLocalPrivateObjectTransport(config.directory, namespace, PRIVATE_READ_MAX_BYTES);
        // The shared upload provider retains the historical CSRM root. This request-local signer uses the
        // approved application's exact object key, with the same configured credentials and no legacy prefix.
        const options = host.config.get("plugin::upload.providerOptions") as Parameters<typeof s3Provider.init>[0];
        const provider = s3Provider.init({ ...options, baseUrl: undefined, rootPath: "" });
        return {
          put: async () => { throw new PrivateStorageError("STORAGE_READ_FAILED"); },
          remove: async () => { throw new PrivateStorageError("STORAGE_READ_FAILED"); },
          read: createSignedPrivateReader({ ...namespace,
            getSignedUrl: (record, key) => provider.getSignedUrl({
              name: "private-file", hash: record.hash, ext: record.ext, mime: "application/octet-stream", size: 0, sizeInBytes: 0,
              url: `https://${config.bucket}.s3.${config.region}.amazonaws.com/${key}`,
            }, {}),
            http: (url, options) => fetch(url, options),
          }),
        };
      },
    });
    const bytes = await storage.read(file.id);
    if (bytes.length > PRIVATE_READ_MAX_BYTES) return fail(503);
    sendStoredFile(ctx, { fileName: file.name, mediaType: file.mime, bytes });
  } catch (error) {
    return fail(error instanceof PrivateStorageError && error.code === "STORAGE_FILE_MISSING" ? 404 : 503);
  }
}
