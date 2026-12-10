import type { Core } from "@strapi/strapi";

import {
  DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES,
  type DeterministicAssessmentRiskTypeName,
} from "../api/csrm-assessment/services/deterministic-assessment-draft-provider";
import { csrmUatFixturesEnabled } from "./seed-plan";

type RiskTypeSeed = {
  description: string;
  controlNumbers: readonly string[];
};

export const ASSESSMENT_RISK_TYPE_SEEDS: Readonly<Record<DeterministicAssessmentRiskTypeName, RiskTypeSeed>> = {
  "Internet Exposure": {
    description: "Risks from services that can be reached from the internet or are hosted by an external provider, such as exposed interfaces, unpatched software and weak authentication.",
    controlNumbers: ["E8-PATCH_APPLICATIONS-003", "V3.1.1"],
  },
  "Personal Information Handling": {
    description: "Risks from collecting, storing, using or sharing personal information, including privacy obligations, who can access the information and how long it is kept.",
    controlNumbers: ["APP-12", "GV.OC-03"],
  },
  "Third-Party Dependency": {
    description: "Risks from relying on an external provider for a service, such as the provider’s own security, its staff’s access to your systems and data, and the continuity of its service.",
    controlNumbers: ["CPS-234-16", "GV.SC-04"],
  },
};

type SeedDocument = { documentId: string; name?: unknown; controlNumber?: unknown };
type SeedDocumentService = {
  create: (input: { data: Record<string, unknown> }) => Promise<SeedDocument>;
  findMany: (input: Record<string, unknown>) => Promise<SeedDocument[]>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<SeedDocument>;
};

function service(strapi: Core.Strapi, uid: string): SeedDocumentService {
  return strapi.documents(uid as never) as unknown as SeedDocumentService;
}

export async function seedAssessmentWorkflow(strapi: Core.Strapi): Promise<void> {
  if (!csrmUatFixturesEnabled()) return;

  // Phase 22 (22-08; D-04, D-06; ruling 8): csrm's development seed creates a missing Risk Type and never overwrites one.
  await reconcileAssessmentRiskTypes(strapi, { createOnly: true });
  strapi.log.info("CSRM assessment workflow RiskType fixtures reconciled.");
}

/**
 * Creates or updates the Risk Types the deterministic assessment draft provider proposes Risks for, each linked to its
 * applicable controls. Unguarded: the development seed above and the Demo bootstrap (`demo:bootstrap reference-data`)
 * both call it. Returns how many Risk Types it reconciled (the seeded name count, in both modes). With `createOnly`
 * (csrm's seed, 22-08; ruling 8) it creates only the missing names and changes nothing stored; without it (demo's
 * reference load) it also updates each stored one, as before. It writes no change row.
 */
export async function reconcileAssessmentRiskTypes(
  strapi: Core.Strapi,
  options: { readonly createOnly?: boolean } = {},
): Promise<number> {
  const riskTypeService = service(strapi, "api::csrm-risk-type.csrm-risk-type");
  const controlService = service(strapi, "api::csrm-control.csrm-control");
  const requiredControlNumbers = [...new Set(DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES
    .flatMap((name) => [...ASSESSMENT_RISK_TYPE_SEEDS[name].controlNumbers]))].sort();
  const controls = await controlService.findMany({
    filters: { controlNumber: { $in: requiredControlNumbers } },
    fields: ["controlNumber"],
    limit: requiredControlNumbers.length,
  });
  const controlsByNumber = new Map(controls.flatMap((control) =>
    typeof control.controlNumber === "string" ? [[control.controlNumber, control] as const] : []));
  const missingControls = requiredControlNumbers.filter((controlNumber) => !controlsByNumber.has(controlNumber));
  if (missingControls.length > 0) {
    throw new Error(`Assessment workflow controls were not found: ${missingControls.join(", ")}.`);
  }

  const existingRiskTypes = await riskTypeService.findMany({
    filters: { name: { $in: [...DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES] } },
    fields: ["name"],
    limit: DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.length,
  });
  const existingByName = new Map(existingRiskTypes.flatMap((riskType) =>
    typeof riskType.name === "string" ? [[riskType.name, riskType] as const] : []));

  for (const name of DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES) {
    const seed = ASSESSMENT_RISK_TYPE_SEEDS[name];
    const data = {
      name,
      description: seed.description,
      applicableControls: [...seed.controlNumbers].sort().map((controlNumber) => controlsByNumber.get(controlNumber)?.documentId),
    };
    const existing = existingByName.get(name);
    if (existing) {
      if (!options.createOnly) await riskTypeService.update({ documentId: existing.documentId, data });
    } else await riskTypeService.create({ data });
  }
  return DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.length;
}
