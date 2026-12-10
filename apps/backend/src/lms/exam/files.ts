import { Readable } from "node:stream";
import type { Core } from "@strapi/strapi";
import s3Provider from "@strapi/provider-upload-aws-s3";
import { readPrivateStorageConfig } from "../../platform/files/config";
import { assertStorageKey } from "../../platform/files/namespace";
import { createLocalPrivateObjectTransport, createPrivateFileStorage, PrivateStorageError, type PrivateFileRepository } from "../../platform/files/storage-port";
import { createSignedPrivateReader, PRIVATE_READ_MAX_BYTES } from "../../platform/files/send-stored-file";

import type { ExamContext } from "../../policies/lms-exam-token";
import { validateLmsInput } from "../http/schemas";
import { recheckExamAdmission } from "./admission";
import { examFailure } from "./token-service";

const FILE = "plugin::upload.file";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
type Row = { id: number; documentId: string; [key: string]: unknown };
export type ExamFileContext = ExamContext & { body: unknown };
const fail = (status: 404 | 503): never => examFailure(status);

/** Stored forward relations prove ownership, including component images; no caller-supplied owner is trusted. */
async function ownedByTest(host: Core.Strapi, fileId: string, testId: string): Promise<boolean> {
  const media = { documentId: fileId };
  for (const [uid, field] of [[PASSAGE, "images"], [QUESTION, "images"], [QUESTION, "options"]]) {
    const owners = await host.db.query(uid as never).findMany({ where: {
      onlineTest: { documentId: testId }, [field]: field === "options" ? { image: media } : media,
    }, populate: { onlineTest: true, ...(uid === QUESTION ? { passage: { populate: { onlineTest: true } } } : {}) } }) as Row[];
    if (owners.some(owner => (owner.onlineTest as Row | null)?.documentId === testId
      && (!owner.passage || ((owner.passage as Row).onlineTest as Row | null)?.documentId === testId))) return true;
  }
  return false;
}

/** Admission and ownership remain under the assignment lock until the bounded private read finishes. */
export async function serveExamFile(host: Core.Strapi, ctx: ExamFileContext): Promise<void> {
  ctx.set("Cache-Control", "no-store"); ctx.set("X-Content-Type-Options", "nosniff");
  const admission = ctx.state.lmsExamAdmission;
  if (!admission || admission.operation !== "get-exam-file") return fail(404);
  const raw = ctx.request?.body;
  const body = raw && typeof raw === "object" && !Array.isArray(raw) && !Object.keys(raw).length ? undefined : raw;
  const input = validateLmsInput("lms/get-exam-file", {
    params: Object.fromEntries(Object.entries(ctx.params ?? {}).filter(([key]) => !/^\d+$/.test(key))),
    query: ctx.query, querystring: ctx.querystring, body,
  });
  const fileId = (input.params as { fileId: string }).fileId;
  await host.db.transaction(async ({ trx }) => {
    await recheckExamAdmission(host, trx, admission, admission.studentDocumentId, admission.testDocumentId);
    if (!await ownedByTest(host, fileId, admission.testDocumentId)) return fail(404);
    const file = await host.db.query(FILE).findOne({ where: { documentId: fileId } }) as Row | null;
    if (!file || typeof file.mime !== "string" || !IMAGE_TYPES.has(file.mime)) return fail(404);
    try {
      const config = readPrivateStorageConfig(process.env, { appRoot: host.dirs.app.root, publicDirectory: host.dirs.static.public });
      if (!config) return fail(503);
      const namespace = { expectedApplication: "lms" as const, kind: config.kind };
      assertStorageKey(namespace, file.hash, file.ext);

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

      ctx.set("Content-Type", file.mime);
      ctx.body = Readable.from([bytes]);
    } catch (error) {
      return fail(error instanceof PrivateStorageError && error.code === "STORAGE_FILE_MISSING" ? 404 : 503);
    }
  });
}
