import type { Core } from "@strapi/strapi";

import { ADMINISTRATION_DETAIL_POPULATE } from "../../api/csrm-administration/services/administration-repository";
import { administrationConfig, type AdministrationKind } from "../../api/csrm-administration/services/administration-config";
import { referenceChangeEntries } from "../../api/csrm-administration/services/administration-workflow";
import { writeConfigurationChanges } from "../../api/csrm-configuration-change/services/change-log";
import { adminPanelOperator } from "./change-source";

/*
 * Phase 22 (22-11; the pilot's ruling P22-E1 item 7; D-12; SC3; docs/security/phase-08-residual-risks.md R-08-48): a
 * Risk Type, Control, Information System or Information Asset created, changed, retired or deleted in the Strapi admin
 * panel is recorded like an Admin's change: one change row per entry, in the write's transaction, with the operator, the
 * instant and each field's old and new value, built by 22-08's one entry builder (`referenceChangeEntries`) and written
 * by the change log's one writer, so panel and operation rows read alike.
 *
 * - Only an admin-panel session is recorded (`adminPanelOperator`: the `admin` or `admin-token` strategy with its user).
 *   CSRM's operations run under CSRM's own identity and write their own row in their own transaction, so this recorder
 *   never acts on them: no change is recorded twice.
 * - Seeds, scripts and direct Document Service calls without a panel session are not recorded (R-08-48's narrowed
 *   remainder).
 * - Registered in `register()` directly after the role-change recorder, so it is inside every outer document middleware.
 *   It reads the record before and after through `strapi.db.query` with the detail read's populate (never
 *   `strapi.documents`, which would re-enter this chain; Pitfall 1); a write that changes nothing writes no row, and a
 *   rolled-back write leaves none.
 */

/** The four reference types the panel recorder watches, each with 22-08's administration kind. */
export const REFERENCE_RECORDING_UIDS: Readonly<Record<string, AdministrationKind>> = Object.freeze({
  "api::csrm-risk-type.csrm-risk-type": "risk-types",
  "api::csrm-control.csrm-control": "controls",
  "api::csrm-information-system.csrm-information-system": "information-systems",
  "api::csrm-information-asset.csrm-information-asset": "information-assets",
});

const RECORDED_ACTIONS: ReadonlySet<string> = new Set(["create", "update", "delete", "clone"]);

type DocumentMiddleware = Parameters<Core.Strapi["documents"]["use"]>[0];
type Row = Record<string, unknown>;
type QueryLayer = { findOne: (query: Row) => Promise<Row | null> };

function isRecord(value: unknown): value is Row {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentIdOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId !== "" ? value.documentId : null;
}

/** The detail read's populate in the query layer's terms (`fields` becomes `select`). */
function queryPopulate(kind: AdministrationKind): Row | undefined {
  const populate = ADMINISTRATION_DETAIL_POPULATE[kind];
  if (populate === undefined) return undefined;
  return Object.fromEntries(Object.entries(populate).map(([relation, options]) => {
    const fields = isRecord(options) && Array.isArray(options.fields) ? options.fields : ["documentId"];
    return [relation, { select: fields }];
  }));
}

/** The record as 22-08's detail read projects it, read through the query layer; null when it does not exist. */
async function readRecord(strapi: Core.Strapi, uid: string, kind: AdministrationKind, documentId: string | null): Promise<Row | null> {
  if (documentId === null) return null;
  const populate = queryPopulate(kind);
  const records = (strapi.db.query as unknown as (uid: string) => QueryLayer)(uid);
  return records.findOne({
    where: { documentId },
    select: [...administrationConfig(kind).projectedFields],
    ...(populate === undefined ? {} : { populate }),
  });
}

/** P22-E1 item 7: always on; acts only on an admin-panel session's writes to the four reference types. */
export function registerReferenceChangeRecording(strapi: Core.Strapi): void {
  const middleware: DocumentMiddleware = async (context, next) => {
    const kind = Object.prototype.hasOwnProperty.call(REFERENCE_RECORDING_UIDS, context.uid) ? REFERENCE_RECORDING_UIDS[context.uid] : undefined;
    if (kind === undefined || !RECORDED_ACTIONS.has(context.action)) return next();
    const operator = adminPanelOperator(strapi);
    if (operator === null) return next();
    const source = documentIdOf(context.params);
    return strapi.db.transaction(async () => {
      const before = context.action === "update" || context.action === "delete" ? await readRecord(strapi, context.uid, kind, source) : null;
      const result = await next();
      const subject = context.action === "update" ? source : context.action === "delete" ? null : documentIdOf(result);
      const after = await readRecord(strapi, context.uid, kind, subject);
      const entries = referenceChangeEntries(kind, before, after);
      if (entries.length > 0) {
        await writeConfigurationChanges(strapi as never, entries.map((entry) => ({ ...entry, origin: "identity-platform" as const, originDetail: { operator } })));
      }
      return result;
    });
  };
  strapi.documents.use(middleware);
}
