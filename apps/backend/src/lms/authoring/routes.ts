import type { Core } from "@strapi/strapi";
import { copyFile, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isApplicationEnabled } from "../../platform/application-config";
import { MAX_DOCX_BYTES, DocxImportError } from "../docx/types";
import { LmsDomainError } from "../model/rules";
import { authoringFailure, loadTest, saveTest, changeDraft, testStats, listTests } from "./service";
import type { AuthoringTestInput } from "./types";
export type AuthoringContext = { state: { session?: { id: string }; userAbility?: { can: (action: string) => boolean } }; params: { testId?: string };
  query?: Record<string, unknown>; request: { body?: unknown; files?: Record<string, unknown> }; body?: unknown };
const AUTHOR = "admin::lms.online-test.author";
const IMPORT = "admin::lms.online-test.import";
function record(value: unknown): Record<string, unknown> { if (!value || typeof value !== "object" || Array.isArray(value)) authoringFailure(400, "Invalid request."); return value as Record<string, unknown>; }
function payload(ctx: AuthoringContext): AuthoringTestInput {
  const body = record(ctx.request.body);
  if (Object.keys(body).some(k => k !== "data")) authoringFailure(400, "Invalid request.");
  return record(body.data) as unknown as AuthoringTestInput;
}
function empty(ctx: AuthoringContext) { if (ctx.request.body != null && Object.keys(record(ctx.request.body)).length) authoringFailure(400, "Invalid request."); }
export async function readDocxUpload(file: unknown, rawConfig: unknown) {
  const upload = record(file);
  if (typeof upload.filepath !== "string" || typeof upload.originalFilename !== "string" || !/\.docx$/i.test(upload.originalFilename)) authoringFailure(400, "Select one DOCX file.");
  const info = await stat(upload.filepath);
  if (!info.isFile() || info.size > MAX_DOCX_BYTES || info.size === 0) authoringFailure(400, "DOCX must be between 1 byte and 20 MiB.");
  const dir = await mkdtemp(join(tmpdir(), "lms-docx-"));
  try {
    const path = join(dir, "import.docx");
    await copyFile(upload.filepath, path);
    if ((await stat(path)).size > MAX_DOCX_BYTES) authoringFailure(400, "DOCX exceeds 20 MiB.");
    const { importDocx } = await import("../docx/enrichment");
    return await importDocx(await readFile(path), rawConfig);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
export function registerAuthoringBoundary(host: Core.Strapi): void {
  host.server.use(async (ctx, next) => {
    // Path test first: this runs on every request, so other applications pay only the match.
    if (/^\/lms\/online-tests(?:\/|$)/i.test(ctx.path) && !isApplicationEnabled("lms")) {
      ctx.status = 404;
      ctx.body = { data: null, error: { status: 404, name: "NotFoundError", message: "Not found.", details: {} } };
      ctx.req.resume();
      return;
    }
    await next();
  });
}
export function registerAuthoringRoutes(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  const route = (method: string, path: string, action: string, operation: (ctx: AuthoringContext, id: string) => Promise<unknown>, list = false) => ({ method, path,
    handler: async (ctx: AuthoringContext) => {
      if (!isApplicationEnabled("lms")) authoringFailure(404, "Not found.");
      if (!ctx.state.session?.id) authoringFailure(401, "An authenticated admin session is required.");
      if (!ctx.state.userAbility?.can(action)) authoringFailure(403, "Forbidden.");
      const id = ctx.params.testId ?? "";
      if (path.includes(":testId") && !/^[a-z0-9]{24}$/.test(id)) authoringFailure(400, "Invalid test identity.");
      if (Object.keys(ctx.query ?? {}).some(k => !list || !["page", "pageSize"].includes(k))) authoringFailure(400, "Invalid query.");
      try { ctx.body = await operation(ctx, id); }
      catch (error) {
        if (error instanceof DocxImportError) authoringFailure(400, "DOCX could not be parsed: " + error.code);
        if (error instanceof LmsDomainError) authoringFailure(error.code === "LMS_DEFINITION_FROZEN" || error.code === "LMS_IMMUTABLE_IDENTITY" ? 409 : 400, error.message);
        throw error;
      }
    }, config: { policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }, "admin::isAuthenticatedAdmin",
      { name: "admin::hasPermissions", config: { actions: [action] } }], auth: { scope: [action] } } });
  host.server.routes({ type: "admin", prefix: "/lms", routes: [
    route("GET", "/online-tests", AUTHOR, async ctx => {
      const integer = (key: string, fallback: number, max: number) => { const raw = ctx.query?.[key]; if (raw === undefined) return fallback;
        if (typeof raw !== "string" || !/^[1-9][0-9]*$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) > max) authoringFailure(400, "Invalid pagination."); return Number(raw); };
      return listTests(host, integer("page", 1, 100000), integer("pageSize", 25, 100));
    }, true),
    route("POST", "/online-tests/import", IMPORT, async ctx => {
      empty(ctx);
      if (!ctx.request.files || Object.keys(ctx.request.files).length !== 1 || !ctx.request.files.file) authoringFailure(400, "Select one DOCX file.");
      return { data: await readDocxUpload(ctx.request.files.file, host.config.get("ai.docx")) };
    }),
    route("POST", "/online-tests", AUTHOR, async ctx => ({ data: await saveTest(host, payload(ctx)) })),
    route("GET", "/online-tests/:testId", AUTHOR, async (_ctx, id) => ({ data: await loadTest(host, id) })),
    route("PUT", "/online-tests/:testId", AUTHOR, async (ctx, id) => ({ data: await saveTest(host, payload(ctx), id) })),
    route("DELETE", "/online-tests/:testId", AUTHOR, async (ctx, id) => { empty(ctx); return { data: await changeDraft(host, id, "delete") }; }),
    route("GET", "/online-tests/:testId/stats", AUTHOR, async (_ctx, id) => ({ data: await testStats(host, id) })),
    route("POST", "/online-tests/:testId/confirm-answer-key", AUTHOR, async (ctx, id) => { empty(ctx); return { data: await changeDraft(host, id, "confirm") }; }),
    route("POST", "/online-tests/:testId/reset", AUTHOR, async (ctx, id) => ({ data: await saveTest(host, payload(ctx), id) })),
  ] } as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}
