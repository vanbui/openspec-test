import type { Core } from "@strapi/strapi";

import { isAdministrationBoot } from "../platform/boot-mode";
import { withIdentityUserLock } from "../iam/identity/user-lock";
import { registeredSourceServiceUserDocumentIds } from "../platform/source-services";
import { isRegisteredSourceService } from "../iam/identity/write-context";
import { LEGACY_APPLICATION_SLUG_MAPPINGS, type ApplicationSlugMapping } from "../platform/application-slugs";
import { runBeforeRoleOwnership } from "../platform/register-role-invariants";

/*
 * Record 8 (docs/contract-gaps/lms-application-slugs.md): rename the persisted Application slugs in place,
 * `idambox-iam` → `iam`, `idambox-csrm` → `csrm`, `idambox-lms` → `lms`. Every mapping is planned read-only first;
 * any collision, duplicate or mixed mapping writes nothing and refuses the boot. The renames then run in one outer
 * transaction under the identity lock. Only the slug column changes, so documentId, id, name, status and every
 * Function link are preserved, and the post-check proves it. A second run is a no-op.
 *
 * The rename is written with the query layer inside the identity transaction rather than the Document Service:
 * the identity write middleware validates every registered source service before an Application write, against the
 * canonical IAM slug, which the row only carries after this write. Every registered source service is validated
 * after the writes instead, in the same transaction, and a failure rolls the whole migration back.
 *
 * The reverse mapping (canonical → legacy) runs only in an administration boot, before starting the previous release.
 */

const APPLICATION = "api::application.application";

export type ApplicationSlugDirection = "forward" | "reverse";
export type ApplicationSlugBlockCode = "COLLISION" | "DUPLICATE_SLUG" | "MIXED_MAPPING";

export type ApplicationSlugStep = { documentId: string; name: string; from: string; to: string; functionCount: number };
export type ApplicationSlugBlock = { code: ApplicationSlugBlockCode; mapping: string; documentIds: string[] };
export type ApplicationSlugPlan = { direction: ApplicationSlugDirection; steps: ApplicationSlugStep[]; blocks: ApplicationSlugBlock[] };

export class ApplicationSlugMigrationError extends Error {
  constructor(readonly code: string, readonly blocks: readonly ApplicationSlugBlock[] = []) {
    super(blocks.length
      ? `${code}: ${blocks.map((block) => `${block.code} ${block.mapping} [${block.documentIds.join(", ")}]`).join("; ")}`
      : code);
    this.name = "ApplicationSlugMigrationError";
  }
}

type ApplicationRow = { id: number; documentId: string; name: string; slug: string; functions?: unknown[] };
type Options = {
  /** Test seam: called after each rename inside the transaction; a throw rolls every rename back. */
  afterStep?: (step: ApplicationSlugStep) => Promise<void> | void;
};

function endpoints(mapping: ApplicationSlugMapping, direction: ApplicationSlugDirection) {
  return direction === "forward" ? { from: mapping.legacy, to: mapping.canonical } : { from: mapping.canonical, to: mapping.legacy };
}

async function rowsWhere(strapi: Core.Strapi, where: Record<string, unknown>): Promise<ApplicationRow[]> {
  return await strapi.db.query(APPLICATION).findMany({ where, populate: { functions: { select: ["id"] } } }) as ApplicationRow[];
}

/** Read-only. Never writes, whatever it finds. */
export async function planApplicationSlugMigration(strapi: Core.Strapi, direction: ApplicationSlugDirection): Promise<ApplicationSlugPlan> {
  const steps: ApplicationSlugStep[] = [];
  const blocks: ApplicationSlugBlock[] = [];
  for (const mapping of LEGACY_APPLICATION_SLUG_MAPPINGS) {
    const { from, to } = endpoints(mapping, direction);
    const label = `${from}->${to}`;
    const source = await rowsWhere(strapi, { slug: from });
    const target = await rowsWhere(strapi, { slug: to });
    const named = await rowsWhere(strapi, { name: mapping.name });
    const ids = (rows: ApplicationRow[]) => rows.map((row) => row.documentId).sort();

    if (source.length > 1 || target.length > 1) {
      blocks.push({ code: "DUPLICATE_SLUG", mapping: label, documentIds: ids([...source, ...target]) });
      continue;
    }
    if (source.length === 1 && target.length === 1) {
      blocks.push({ code: "COLLISION", mapping: label, documentIds: ids([...source, ...target]) });
      continue;
    }
    const strays = named.filter((row) => row.slug !== from && row.slug !== to);
    // Record 8 blocks a misnamed row only on the slug being moved; an already-moved row is left as it is.
    const misnamed = source.filter((row) => row.name !== mapping.name);
    if (strays.length || misnamed.length) {
      blocks.push({ code: "MIXED_MAPPING", mapping: label, documentIds: ids([...strays, ...misnamed]) });
      continue;
    }
    if (source.length === 1) {
      const row = source[0];
      steps.push({ documentId: row.documentId, name: row.name, from, to, functionCount: row.functions?.length ?? 0 });
    }
  }
  return { direction, steps, blocks };
}

async function migrate(strapi: Core.Strapi, direction: ApplicationSlugDirection, options: Options): Promise<ApplicationSlugPlan> {
  const plan = await planApplicationSlugMigration(strapi, direction);
  if (plan.blocks.length) throw new ApplicationSlugMigrationError("APPLICATION_SLUG_MIGRATION_BLOCKED", plan.blocks);
  if (!plan.steps.length) return plan;

  await withIdentityUserLock(strapi, undefined, async () => {
    for (const step of plan.steps) {
      await strapi.db.query(APPLICATION).update({ where: { documentId: step.documentId, slug: step.from }, data: { slug: step.to } });
      await options.afterStep?.(step);
    }
    for (const step of plan.steps) {
      const after = await rowsWhere(strapi, { slug: step.to });
      if (after.length !== 1 || after[0].documentId !== step.documentId || after[0].name !== step.name
        || (after[0].functions?.length ?? 0) !== step.functionCount || (await rowsWhere(strapi, { slug: step.from })).length) {
        throw new ApplicationSlugMigrationError("APPLICATION_SLUG_MIGRATION_POSTCHECK");
      }
    }
    // Forward: every bound source service must still validate against the code running this migration, or it all rolls
    // back. Reverse restores the slugs the previous release validates at its own boot, so this code cannot judge them.
    if (direction === "reverse") return;
    // Role ownership is assigned by the next boot step, so an unowned service Role is accepted here (and only here).
    await runBeforeRoleOwnership(async () => {
      for (const id of (await registeredSourceServiceUserDocumentIds(strapi)).sort()) {
        if (!await isRegisteredSourceService(strapi, id)) throw new ApplicationSlugMigrationError("APPLICATION_SLUG_MIGRATION_SOURCE_SERVICE");
      }
    });
  });
  return plan;
}

/** Bootstrap step (wired in 01-05e): legacy → canonical. */
export async function migrateApplicationSlugs(strapi: Core.Strapi, options: Options = {}): Promise<ApplicationSlugPlan> {
  const plan = await migrate(strapi, "forward", options);
  for (const step of plan.steps) {
    strapi.log.info(`Application ${step.documentId} slug migrated from ${step.from} to ${step.to}.`);
  }
  return plan;
}

/** Rollback before starting the previous release: canonical → legacy, administration boots only. */
export async function reverseApplicationSlugs(strapi: Core.Strapi, options: Options = {}): Promise<ApplicationSlugPlan> {
  if (!isAdministrationBoot()) throw new ApplicationSlugMigrationError("APPLICATION_SLUG_REVERSE_ADMINISTRATION_ONLY");
  return migrate(strapi, "reverse", options);
}
