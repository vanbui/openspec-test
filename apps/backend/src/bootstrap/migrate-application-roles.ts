import type { Core } from "@strapi/strapi";

import catalogue from "./idambox-csrm-role-function-api-catalogue.json";
import { withIdentityUserLock } from "../iam/identity/user-lock";
import { registeredSourceServiceUserDocumentIds } from "../iam/identity/source-principal";
import { isRegisteredSourceService } from "../iam/identity/write-context";
import { APPLICATION_SLUGS } from "../platform/application-slugs";
import {
  RoleInvariantError,
  roleOwnershipSchema,
  runGrantsGenerationBackfill,
  runRoleOwnershipMigrationWrite,
} from "../platform/register-role-invariants";

/*
 * Role ownership migration (docs/contract-gaps/lms-requestor-migration.md, record 4) and the grantsGeneration NULL
 * backfill (record 5). Runs on every boot once the approved schema is registered, seeds on or off, administration mode
 * included, after the slug migration and the database invariants and before seeds, workers and routes.
 *
 * Planning is read-only. A Role is matched to a catalogue entry by exact name, the seed's existing key; ownership is
 * never inferred from names otherwise. Any block writes nothing and refuses the boot with documentIds and reason codes.
 * Writes run in one outer transaction through the Document Service, `{ application, birthright }` only: the IAM service
 * Role first, other non-birthright Roles next, birthright Roles last. A post-check compares ids, members and Function
 * links with the plan and revalidates every registered source service.
 */

const ROLE = "api::role.role";
const APPLICATION = "api::application.application";
const USER = "api::idambox-user.idambox-user";

/** Student, Tutor and Parent (lms-phase-20-families-consent item 13), from the LMS catalogue; recognised, never adopted. */
const LMS_DRAFT_ROLE_NAMES = new Set(["Student", "Tutor", "Parent"]);
const IAM_SERVICE_ROLE_NAME = "Identity Provisioning";

type CatalogueRole = { name: string; application?: string; birthright?: boolean };

export type RoleOwnershipBlockCode =
  | "MIXED_APPLICATION" | "LMS_ROLE_BEFORE_SEED" | "NO_OWNERSHIP_EVIDENCE" | "CONFLICTING_STORED_OWNER"
  | "BIRTHRIGHT_CONFLICT" | "MISSING_APPLICATION" | "CATALOGUE_OWNER_MISSING";
export type RoleOwnershipBlock = { code: RoleOwnershipBlockCode; documentIds: string[] };
export type RoleOwnershipStep = {
  documentId: string; application: string; applicationSlug: string; birthright: boolean; source: "catalogue" | "functions";
  members: number; functions: number;
};
export type RoleOwnershipPlan = { steps: RoleOwnershipStep[]; blocks: RoleOwnershipBlock[]; unchanged: number };

export class RoleOwnershipMigrationError extends Error {
  constructor(readonly code: string, readonly blocks: readonly RoleOwnershipBlock[] = []) {
    super(blocks.length ? `${code}: ${blocks.map((block) => `${block.code} [${block.documentIds.join(", ")}]`).join("; ")}` : code);
    this.name = "RoleOwnershipMigrationError";
  }
}

type Ref = { documentId: string; slug: string };
type RoleRow = {
  id: number; documentId: string; name: string; birthright: boolean | null; application: Ref | null;
  functions?: Array<{ documentId: string; application: Ref | null }>; idamboxUsers?: Array<{ documentId: string }>;
};

function catalogueRoles(source: { roles: CatalogueRole[] }): Map<string, CatalogueRole> {
  return new Map(source.roles.map((role) => [role.name, role]));
}

async function readRoles(strapi: Core.Strapi): Promise<RoleRow[]> {
  return await strapi.db.query(ROLE).findMany({
    orderBy: { documentId: "asc" },
    populate: {
      application: { select: ["documentId", "slug"] },
      functions: { select: ["documentId"], populate: { application: { select: ["documentId", "slug"] } } },
      idamboxUsers: { select: ["documentId"] },
    },
  }) as RoleRow[];
}

/** Read-only. */
export async function planRoleOwnershipMigration(strapi: Core.Strapi,
  source: { roles: CatalogueRole[] } = catalogue as { roles: CatalogueRole[] }): Promise<RoleOwnershipPlan> {
  const entries = catalogueRoles(source);
  const applications = new Map((await strapi.db.query(APPLICATION).findMany({ select: ["documentId", "slug"] }) as Ref[])
    .map((row) => [row.slug, row]));
  const steps: RoleOwnershipStep[] = [];
  const blocks: RoleOwnershipBlock[] = [];
  const block = (code: RoleOwnershipBlockCode, ...documentIds: string[]) => blocks.push({ code, documentIds: documentIds.sort() });
  let unchanged = 0;
  const birthrights = new Map<string, string[]>();

  for (const role of await readRoles(strapi)) {
    const functionOwners = new Set((role.functions ?? []).map((fn) => fn.application?.documentId ?? "__none__"));
    const entry = entries.get(role.name);
    let owner: Ref | undefined;
    let birthright = false;
    let derived: RoleOwnershipStep["source"];
    // Already owned outside the CSRM catalogue (written under the Role invariants, LMS Roles once Phase 3 seeds them):
    // left as it is, record 4's no-op. Its Functions must still all be its owner's, and its stored birthright counts
    // toward one per Application.
    if (!entry && role.application && typeof role.birthright === "boolean") {
      if ([...functionOwners].some((id) => id !== role.application!.documentId)) { block("MIXED_APPLICATION", role.documentId); continue; }
      unchanged++;
      if (role.birthright) birthrights.set(role.application.documentId, [...(birthrights.get(role.application.documentId) ?? []), role.documentId]);
      continue;
    }
    if (entry) {
      if (!entry.application || typeof entry.birthright !== "boolean") { block("CATALOGUE_OWNER_MISSING", role.documentId); continue; }
      owner = applications.get(entry.application);
      if (!owner) { block("MISSING_APPLICATION", role.documentId); continue; }
      if ([...functionOwners].some((id) => id !== owner!.documentId)) { block("MIXED_APPLICATION", role.documentId); continue; }
      birthright = entry.birthright;
      derived = "catalogue";
    } else if (LMS_DRAFT_ROLE_NAMES.has(role.name)) {
      block("LMS_ROLE_BEFORE_SEED", role.documentId);
      continue;
    } else {
      if (functionOwners.size === 0) { block("NO_OWNERSHIP_EVIDENCE", role.documentId); continue; }
      if (functionOwners.size > 1 || functionOwners.has("__none__")) { block("MIXED_APPLICATION", role.documentId); continue; }
      const id = [...functionOwners][0];
      owner = role.functions!.find((fn) => fn.application?.documentId === id)!.application!;
      derived = "functions";
    }
    if (role.application && role.application.documentId !== owner.documentId) { block("CONFLICTING_STORED_OWNER", role.documentId); continue; }
    // Already owned by the derived Application: a no-op (record 4), unless schema sync left birthright NULL. Its stored
    // birthright still counts toward one per Application.
    if (role.application && typeof role.birthright === "boolean") {
      unchanged++;
      if (role.birthright) birthrights.set(owner.documentId, [...(birthrights.get(owner.documentId) ?? []), role.documentId]);
      continue;
    }
    if (birthright) birthrights.set(owner.documentId, [...(birthrights.get(owner.documentId) ?? []), role.documentId]);
    steps.push({ documentId: role.documentId, application: owner.documentId, applicationSlug: owner.slug, birthright,
      source: derived, members: role.idamboxUsers?.length ?? 0, functions: role.functions?.length ?? 0 });
  }
  for (const ids of birthrights.values()) if (ids.length > 1) block("BIRTHRIGHT_CONFLICT", ...ids);
  // Order: the IAM service Role first, other non-birthright Roles next, birthright Roles last.
  const rank = (step: RoleOwnershipStep) => (step.birthright ? 2 : step.applicationSlug === APPLICATION_SLUGS.IAM ? 0 : 1);
  steps.sort((left, right) => rank(left) - rank(right) || left.documentId.localeCompare(right.documentId));
  return { steps, blocks, unchanged };
}

export async function migrateApplicationRoles(strapi: Core.Strapi,
  options: { source?: { roles: CatalogueRole[] }; afterStep?: (step: RoleOwnershipStep) => Promise<void> | void } = {}): Promise<RoleOwnershipPlan> {
  if (roleOwnershipSchema(strapi) === "legacy") return { steps: [], blocks: [], unchanged: 0 };
  const plan = await planRoleOwnershipMigration(strapi, options.source);
  if (plan.blocks.length) throw new RoleOwnershipMigrationError("ROLE_OWNERSHIP_MIGRATION_BLOCKED", plan.blocks);
  if (plan.steps.length) {
    const before = new Map((await readRoles(strapi)).map((role) => [role.documentId, role]));
    await withIdentityUserLock(strapi, undefined, async () => {
      for (const step of plan.steps) {
        const data = { application: step.application, birthright: step.birthright };
        await runRoleOwnershipMigrationWrite(step.documentId, () => strapi.documents(ROLE).update({ documentId: step.documentId, data } as never));
        await options.afterStep?.(step);
      }
      const after = new Map((await readRoles(strapi)).map((role) => [role.documentId, role]));
      for (const [documentId, role] of before) {
        const now = after.get(documentId);
        const step = plan.steps.find((entry) => entry.documentId === documentId);
        const ids = (rows?: Array<{ documentId: string }>) => (rows ?? []).map((row) => row.documentId).sort().join(",");
        if (!now || now.id !== role.id || now.name !== role.name || ids(now.functions) !== ids(role.functions)
          || ids(now.idamboxUsers) !== ids(role.idamboxUsers)
          || (step && (now.application?.documentId !== step.application || now.birthright !== step.birthright))) {
          throw new RoleOwnershipMigrationError("ROLE_OWNERSHIP_MIGRATION_POSTCHECK");
        }
      }
      for (const id of (await registeredSourceServiceUserDocumentIds(strapi)).sort()) {
        if (!await isRegisteredSourceService(strapi, id)) throw new RoleOwnershipMigrationError("ROLE_OWNERSHIP_MIGRATION_SOURCE_SERVICE");
      }
    });
    for (const step of plan.steps) {
      strapi.log.info(`Role ${step.documentId} owned by ${step.applicationSlug} (${step.source}${step.birthright ? ", birthright" : ""}).`);
    }
  }
  await assertEveryRoleOwned(strapi);
  return plan;
}

export async function assertEveryRoleOwned(strapi: Core.Strapi): Promise<void> {
  if (roleOwnershipSchema(strapi) === "legacy") return;
  for (const role of await readRoles(strapi)) {
    if (!role.application || typeof role.birthright !== "boolean") throw new RoleInvariantError("IDAMBOX_ROLE_APPLICATION_REQUIRED");
  }
}

/** Record 5: NULL grantsGeneration becomes 0 through the Document Service under migration-only authority; none may remain. */
export async function backfillGrantsGeneration(strapi: Core.Strapi): Promise<number> {
  if (roleOwnershipSchema(strapi) === "legacy") return 0;
  const missing = await strapi.db.query(USER).findMany({ where: { grantsGeneration: { $null: true } }, select: ["documentId"] }) as Array<{ documentId: string }>;
  for (const { documentId } of missing) {
    await runGrantsGenerationBackfill(documentId, () => strapi.documents(USER).update({ documentId, data: { grantsGeneration: 0 } } as never));
  }
  if (await strapi.db.query(USER).count({ where: { grantsGeneration: { $null: true } } })) {
    throw new Error("IDAMBOX_GRANTS_GENERATION_BACKFILL_INCOMPLETE");
  }
  return missing.length;
}
