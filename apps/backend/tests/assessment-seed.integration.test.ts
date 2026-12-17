import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";

import { reconcileAssessmentRiskTypes, seedAssessmentWorkflow, ASSESSMENT_RISK_TYPE_SEEDS } from "../src/bootstrap/seed-assessment-workflow";
import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { seedQuestionnaireWorkflow } from "../src/bootstrap/seed-questionnaire-workflow";
import { DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES } from "../src/api/csrm-assessment/services/deterministic-assessment-draft-provider";
import { compileBackendOnce } from "./helpers/backend-build";

type Document = { documentId: string; [key: string]: unknown };
type DocumentService = {
  count: (input?: Record<string, unknown>) => Promise<number>;
  delete: (input: { documentId: string }) => Promise<unknown>;
  findMany: (input: Record<string, unknown>) => Promise<Document[]>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Document>;
};
type RunningStrapi = {
  dirs: { app: { root: string } };
  documents: (uid: string) => DocumentService;
  destroy: () => Promise<void>;
};

const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "assessment-seed-tests");
const databaseFilename = path.join(databaseDir, `assessment-seed-${process.pid}.sqlite`);
const originalEnvironment = new Map(
  ["NODE_ENV", "CSRM_ENVIRONMENT", "CSRM_DEV_IDENTITY", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CORE", "DATABASE_CLIENT", "DATABASE_FILENAME", "STRAPI_ADMIN_AUTO_OPEN", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION"]
    .map((name) => [name, process.env[name]] as const),
);

let strapi: RunningStrapi;

async function withSeedEnvironment(
  values: { nodeEnv?: string; environment?: string; identity?: string; seed?: string },
  action: () => Promise<void>,
) {
  const entries = [
    ["NODE_ENV", values.nodeEnv],
    ["CSRM_ENVIRONMENT", values.environment],
    ["CSRM_DEV_IDENTITY", values.identity],
    ["IDAMBOX_SEED_CSRM", values.seed],
  ] as const;
  const previous = new Map(entries.map(([name]) => [name, process.env[name]]));
  for (const [name, value] of entries) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    await action();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

async function findBy(uid: string, filters: Record<string, unknown>, populate?: Record<string, unknown>) {
  return strapi.documents(uid).findMany({ filters, ...(populate ? { populate } : {}), limit: 100 });
}

before(async () => {
  await mkdir(databaseDir, { recursive: true });
  await rm(databaseFilename, { force: true });
  process.env.APP_KEYS = "assessment-seed-test-1,assessment-seed-test-2";
  process.env.ADMIN_JWT_SECRET = "assessment-seed-admin";
  process.env.API_TOKEN_SALT = "assessment-seed-api";
  process.env.TRANSFER_TOKEN_SALT = "assessment-seed-transfer";
  process.env.ENCRYPTION_KEY = "assessment-seed-encryption";
  process.env.JWT_SECRET = "assessment-seed-jwt";
  process.env.DATABASE_CLIENT = "sqlite";
  process.env.DATABASE_FILENAME = path.relative(appDir, databaseFilename);
  process.env.IDAMBOX_SEED_CSRM = "false";
  process.env.IDAMBOX_SEED_CORE = "false";
  process.env.STRAPI_DISABLE_UPDATE_NOTIFICATION = "true";
  // Tests never reach Keycloak, whatever the developer .env enables.
  process.env.IDAMBOX_KEYCLOAK_PROVISIONING = "false";
  process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = "false";
  process.env.STRAPI_ADMIN_AUTO_OPEN = "false";

  const strapiPackage = require("@strapi/strapi") as {
    compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
    createStrapi: (options: { appDir: string; distDir: string }) => RunningStrapi & { load: () => Promise<RunningStrapi> };
  };
  const compiled = await compileBackendOnce(appDir, strapiPackage.compileStrapi);
  strapi = await strapiPackage.createStrapi(compiled).load();
  (strapi as unknown as { cron?: { destroy?: () => void } }).cron?.destroy?.();

  process.env.IDAMBOX_SEED_CSRM = "true";
  await seedCsrmData(strapi as never);
});

after(async () => {
  if (strapi) await strapi.destroy();
  await rm(databaseFilename, { force: true });
  for (const [name, value] of originalEnvironment) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

async function seededControl(controlNumber: string): Promise<Document> {
  const [control] = await findBy("api::csrm-control.csrm-control", { controlNumber: { $eq: controlNumber } });
  assert.ok(control, `${controlNumber} is seeded`);
  return control;
}

/*
 * D-36, D-44 (UI-SPEC §16.3): the Australian Privacy Principles read as Schedule 1 titles them, in sentence
 * case, and the fragment of each truncated title no longer opens its legal text (the seed copies legalText
 * into the description). APP-7's text opens with its own heading, which is not a leak.
 */
test("ADMIN-05 the seeded Privacy Principles carry their complete titles and legal text", async () => {
  assert.equal((await seededControl("APP-1")).name, "APP-1 — Open and transparent management of personal information");
  assert.equal((await seededControl("APP-2")).name, "APP-2 — Anonymity and pseudonymity");
  const app11 = await seededControl("APP-11");
  assert.equal(app11.name, "APP-11 — Security of personal information");
  assert.ok(String(app11.description).startsWith("11.1 If an APP entity holds"), String(app11.description).slice(0, 60));
  assert.ok(String((await seededControl("APP-7")).description).startsWith("Direct marketing 7.1"));
});

/*
 * Phase 22 (22-08; D-04, D-06; ruling 8, P22-E1 item 9): csrm's seeds are create-only. A seeded start creates a
 * missing control or Risk Type and leaves every stored one exactly as stored, so Phase 10's start-time repairs (10-23's
 * seed-owned-value rule, WR-101 and D-46 fix 3) retire: each repair test below now proves the start leaves the stored
 * record unchanged, and restores the record it changed so later tests read the seeded values.
 */
const CONTROL_STORED_FIELDS = ["name", "description", "controlReference", "framework", "frameworkSource", "frameworkVersion", "sourceData"] as const;

async function restoreControl(control: Document): Promise<void> {
  await strapi.documents("api::csrm-control.csrm-control").update({
    documentId: control.documentId,
    data: Object.fromEntries(CONTROL_STORED_FIELDS.map((field) => [field, control[field] ?? null])),
  });
}

async function assertStartLeavesStored(controlNumber: string, stored: Document): Promise<void> {
  await seedCsrmData(strapi as never);
  const after = await seededControl(controlNumber);
  assert.equal(after.documentId, stored.documentId, `${controlNumber} keeps its record`);
  for (const field of CONTROL_STORED_FIELDS) {
    assert.deepEqual(after[field] ?? null, stored[field] ?? null, `a seeded start leaves ${controlNumber}'s stored ${field}`);
  }
  assert.equal(String(after.updatedAt), String(stored.updatedAt), `a seeded start leaves ${controlNumber} untouched`);
  assert.equal(await strapi.documents("api::csrm-control.csrm-control").count(), 2_646);
}

/*
 * An earlier seed stored the catalogue entry it read in sourceData beside the description it derived from
 * it, so a value the seed wrote is recognisable: the stored description is the one the stored sourceData
 * gives. These fixtures store both halves of what that earlier seed wrote.
 */
async function storeEarlierSeed(control: Document, entry: Record<string, unknown>, description: string): Promise<void> {
  const sourceData = control.sourceData as { control: Record<string, unknown> } & Record<string, unknown>;
  assert.ok(sourceData?.control, `${String(control.controlNumber)} stores its catalogue entry`);
  await strapi.documents("api::csrm-control.csrm-control").update({
    documentId: control.documentId,
    data: { description, sourceData: { ...sourceData, control: { ...sourceData.control, ...entry } } },
  });
}

test("ADMIN-05 22-08 a seeded start leaves a Privacy Principle an earlier seed stored truncated as stored (create-only)", async () => {
  const app11 = await seededControl("APP-11");
  const truncated = "information 11.1 If an APP entity holds personal information";
  try {
    await storeEarlierSeed(app11, { title: "security of personal", legalText: truncated }, truncated);
    await strapi.documents("api::csrm-control.csrm-control").update({
      documentId: app11.documentId,
      data: { name: "APP-11 — security of personal" },
    });
    const stored = await seededControl("APP-11");
    assert.equal(stored.description, truncated);
    await assertStartLeavesStored("APP-11", stored);
  } finally {
    await restoreControl(app11);
  }
});

/*
 * The Controls contract bounds a control description at 10,000 characters. An earlier seed stored APP-13's
 * catalogue text with Schedule 2 and the compilation's endnotes appended (100,973 characters), and every
 * list or picker page holding APP-13 failed the web's closed parser. The seed wrote that value, so the next
 * seeded start replaces it with APP 13's own paragraphs. An operator's own description of a seeded control
 * is never overwritten, unless it is beyond the bound, which no valid write can store.
 */
const APP_13_END = "for associating the statement with the personal information (as the case may be).";

function assertCuratedApp13(description: unknown): void {
  const text = String(description);
  assert.ok(text.length <= 10_000, `APP-13 is within the 10,000-character bound: ${text.length}`);
  assert.ok(text.startsWith("Correction 13.1 If:"), text.slice(0, 60));
  assert.ok(text.endsWith(APP_13_END), text.slice(-90));
}

test("ADMIN-05 22-08 a seeded start leaves the over-long APP-13 text an earlier seed stored as stored (create-only)", async () => {
  const app13 = await seededControl("APP-13");
  assertCuratedApp13(app13.description);
  const overLong = `${String(app13.description)} Statutory Tort for Serious Invasions of Privacy Schedule 2 ${"Endnotes Endnote 4—Amendment history ".repeat(2_700)}`.trim();
  assert.ok(overLong.length > 100_000);
  try {
    await storeEarlierSeed(app13, { legalText: overLong }, overLong);
    const stored = await seededControl("APP-13");
    assert.equal(String(stored.description).length, overLong.length);
    await assertStartLeavesStored("APP-13", stored);
  } finally {
    await restoreControl(app13);
  }
});

test("ADMIN-05 a seeded start keeps an operator's own description of a seeded control, then changes nothing", async () => {
  const app13 = await seededControl("APP-13");
  const operatorDescription = "Our reading of APP 13: correct personal information on request, within 30 days for an agency.";
  await strapi.documents("api::csrm-control.csrm-control").update({ documentId: app13.documentId, data: { description: operatorDescription } });

  await seedCsrmData(strapi as never);
  const kept = await seededControl("APP-13");
  assert.equal(kept.description, operatorDescription, "the seed never overwrites an operator's description");
  await seedCsrmData(strapi as never);
  const unchanged = await seededControl("APP-13");
  assert.equal(unchanged.description, operatorDescription);
  assert.equal(String(unchanged.updatedAt), String(kept.updatedAt), "a further seeded start leaves APP-13 untouched");
});

test("ADMIN-05 22-08 a seeded start leaves a stored description beyond the bound as stored, whoever stored it (create-only)", async () => {
  // The test before this one leaves the operator's description; the seeded record is read back from its catalogue entry.
  const app13 = await seededControl("APP-13");
  const seeded = { ...app13, description: (app13.sourceData as { control: { legalText: string } }).control.legalText };
  assertCuratedApp13(seeded.description);
  const beyondBound = "word ".repeat(2_001).trim();
  assert.ok(beyondBound.length > 10_000);
  try {
    await strapi.documents("api::csrm-control.csrm-control").update({ documentId: app13.documentId, data: { description: beyondBound } });
    await assertStartLeavesStored("APP-13", await seededControl("APP-13"));
  } finally {
    await restoreControl(seeded);
  }
});

/*
 * WR-101: the seed replaces only a value it wrote itself, for every field it derives from the stored
 * catalogue entry and framework, not just the name and description. An operator who clears a seeded
 * control's description, or edits its reference or framework facts through Administration, keeps that
 * edit on every seeded start; a value the seed wrote still follows the catalogue.
 */
const OPERATOR_EDITABLE_SEED_FIELDS = ["controlReference", "description", "framework", "frameworkSource", "frameworkVersion"] as const;

async function restoreSeededFields(control: Document): Promise<void> {
  await strapi.documents("api::csrm-control.csrm-control").update({
    documentId: control.documentId,
    data: Object.fromEntries(OPERATOR_EDITABLE_SEED_FIELDS.map((field) => [field, control[field] ?? null])),
  });
}

test("ADMIN-05 WR-101 a seeded start keeps an operator's cleared description of a seeded control, then changes nothing", async () => {
  const control = await seededControl("APP-5");
  assert.ok(typeof control.description === "string" && control.description.length > 0, "APP-5 is seeded with a description");
  try {
    await strapi.documents("api::csrm-control.csrm-control").update({ documentId: control.documentId, data: { description: null } });

    await seedCsrmData(strapi as never);
    const kept = await seededControl("APP-5");
    assert.equal(kept.description, null, "the seed never restores a description an operator cleared");
    await seedCsrmData(strapi as never);
    const unchanged = await seededControl("APP-5");
    assert.equal(unchanged.description, null);
    assert.equal(String(unchanged.updatedAt), String(kept.updatedAt), "a further seeded start leaves APP-5 untouched");
  } finally {
    await restoreSeededFields(control);
  }
});

test("ADMIN-05 WR-101 a seeded start keeps an operator's reference and framework edits of a seeded control, then changes nothing", async () => {
  const control = await seededControl("APP-5");
  for (const field of ["controlReference", "framework", "frameworkSource", "frameworkVersion"] as const) {
    assert.ok(typeof control[field] === "string" && (control[field] as string).length > 0, `APP-5 is seeded with a ${field}`);
  }
  const operatorEdits = {
    controlReference: "Our register: APP 5 notification",
    framework: "Privacy Act 1988 (our reading)",
    frameworkSource: "https://intranet.example/privacy/app-5",
    frameworkVersion: null,
  };
  try {
    await strapi.documents("api::csrm-control.csrm-control").update({ documentId: control.documentId, data: operatorEdits });

    await seedCsrmData(strapi as never);
    const kept = await seededControl("APP-5");
    for (const [field, value] of Object.entries(operatorEdits)) {
      assert.equal(kept[field], value, `the seed never overwrites an operator's ${field}`);
    }
    await seedCsrmData(strapi as never);
    const unchanged = await seededControl("APP-5");
    assert.equal(String(unchanged.updatedAt), String(kept.updatedAt), "a further seeded start leaves APP-5 untouched");
  } finally {
    await restoreSeededFields(control);
  }
});

test("ADMIN-05 WR-101 22-08 a seeded start leaves a reference and framework version an earlier seed wrote as stored (create-only)", async () => {
  const control = await seededControl("APP-5");
  const sourceData = control.sourceData as { control: Record<string, unknown>; catalogue: { framework: Record<string, unknown> } } & Record<string, unknown>;
  assert.ok(sourceData?.control && sourceData.catalogue?.framework, "APP-5 stores its catalogue entry and framework");
  // What an earlier seed wrote from an earlier catalogue: the stored entry and framework, and the values derived from them.
  await strapi.documents("api::csrm-control.csrm-control").update({
    documentId: control.documentId,
    data: {
      controlReference: "Schedule 1, APP 5 (earlier)",
      frameworkVersion: "Compilation 41",
      sourceData: {
        ...sourceData,
        catalogue: { ...sourceData.catalogue, framework: { ...sourceData.catalogue.framework, version: "Compilation 41" } },
        control: { ...sourceData.control, sourceClause: "Schedule 1, APP 5 (earlier)" },
      },
    },
  });

  try {
    const stored = await seededControl("APP-5");
    assert.equal(stored.controlReference, "Schedule 1, APP 5 (earlier)");
    await assertStartLeavesStored("APP-5", stored);
  } finally {
    await restoreControl(control);
  }
});

/*
 * D-46 (operator decision 15): an Annex A control carries the standard's control name from the CSRM
 * title file, and no ISO control text. A database seeded before the titles existed stores the bare
 * number; the next seeded start renames it, and a further seeded start changes nothing (D-36).
 */
test("ADMIN-05 D-46 a seeded start names an Annex A control and loads no ISO text", async () => {
  const control = await seededControl("5.1");
  assert.equal(control.name, "5.1 — Policies for information security");
  assert.ok(control.description === null || control.description === undefined, `5.1 has no description: ${String(control.description)}`);
});

test("ADMIN-05 D-46 22-08 a seeded start leaves a control an earlier seed stored by its number as stored (create-only)", async () => {
  const control = await seededControl("5.1");
  try {
    await strapi.documents("api::csrm-control.csrm-control").update({ documentId: control.documentId, data: { name: "5.1" } });
    const stored = await seededControl("5.1");
    assert.equal(stored.name, "5.1");
    await assertStartLeavesStored("5.1", stored);
  } finally {
    await restoreControl(control);
  }
});

/*
 * D-46: after a seeded start no stored control is named by its number alone, and an APRA or PSPF
 * requirement keeps its clause or section as its reference and its paragraph as its description.
 */
test("ADMIN-05 D-46 a seeded start leaves no control named by its number alone", async () => {
  const untitled: string[] = [];
  let total = 0;
  for (let start = 0; ; start += 1_000) {
    const page = await strapi.documents("api::csrm-control.csrm-control").findMany({
      fields: ["controlNumber", "name"], sort: ["controlNumber:asc"], limit: 1_000, start,
    });
    total += page.length;
    untitled.push(...page.filter((control) => !control.name || control.name === control.controlNumber).map((control) => String(control.controlNumber)));
    if (page.length < 1_000) break;
  }
  assert.equal(total, 2_646);
  assert.deepEqual(untitled, []);
});

test("ADMIN-05 D-46 a titled APRA or PSPF requirement keeps its reference and its paragraph", async () => {
  for (const [controlNumber, reference, paragraphStart] of [
    ["CPS-234-15", "Clause 15", "An APRA -regulated entity must maintain an information security capability"],
    ["PSPF-001", "Section 01", "The Department of State supports portfolio entities"],
  ] as const) {
    const control = await seededControl(controlNumber);
    assert.match(String(control.name), new RegExp(`^${controlNumber} — \\S.{2,}`), `${controlNumber} carries a title`);
    assert.equal(control.controlReference, reference, `${controlNumber} keeps its source reference`);
    assert.ok(String(control.description).startsWith(paragraphStart), `${controlNumber} keeps its paragraph: ${String(control.description).slice(0, 80)}`);
  }
});

/*
 * 10-23 walkthrough fix 3: the development database already holds 10-22's titles, some of which narrowed
 * their paragraph. A seeded start replaces a name the seed wrote (an earlier seeded title, or the bare number)
 * with the corrected title, and never an operator's own name for a seeded control.
 */
/*
 * CPS-230-34 has carried three seeded titles: 10-22's, fix 3's and fix 3c's (the audit's correction of "material
 * harm to … the financial system" to its paragraph's "material adverse impact … or its role in the financial
 * system"). A database seeded at either earlier fix is renamed.
 */
const CPS_230_34_EARLIER = [
  "CPS-230-34 — Critical operations defined by adverse customer impact",
  "CPS-230-34 — Critical operations defined by material harm to customers or the financial system",
];
const CPS_230_34_CORRECTED = "CPS-230-34 — Critical operations: material adverse impact on customers or financial system role";

test("ADMIN-05 D-46 fix 3 22-08: a seeded start leaves a control stored under any earlier seeded title as stored (create-only)", async () => {
  const control = await seededControl("CPS-230-34");
  assert.equal(control.name, CPS_230_34_CORRECTED, "a fresh seed stores the current title");
  try {
    for (const earlierName of CPS_230_34_EARLIER) {
      await strapi.documents("api::csrm-control.csrm-control").update({ documentId: control.documentId, data: { name: earlierName } });
      const stored = await seededControl("CPS-230-34");
      assert.equal(stored.name, earlierName);
      await assertStartLeavesStored("CPS-230-34", stored);
    }
  } finally {
    await restoreControl(control);
  }
});

test("ADMIN-05 D-46 fix 3: a seeded start keeps an operator's own name for a seeded control, then changes nothing", async () => {
  const control = await seededControl("CPS-230-57");
  const operatorName = "CPS-230-57 — Our reading: relief for exchanges and clearing houses";
  await strapi.documents("api::csrm-control.csrm-control").update({ documentId: control.documentId, data: { name: operatorName } });

  await seedCsrmData(strapi as never);
  const kept = await seededControl("CPS-230-57");
  assert.equal(kept.name, operatorName, "the seed never overwrites an operator's name");
  await seedCsrmData(strapi as never);
  const unchanged = await seededControl("CPS-230-57");
  assert.equal(unchanged.name, operatorName);
  assert.equal(String(unchanged.updatedAt), String(kept.updatedAt), "a further seeded start leaves CPS-230-57 untouched");

  await strapi.documents("api::csrm-control.csrm-control").update({ documentId: control.documentId, data: { name: control.name } });
});

test("assessment workflow RiskType seed requires every exact development gate", async () => {
  for (const values of [
    { nodeEnv: "production", environment: "development", identity: "true", seed: "true" },
    { nodeEnv: "development", environment: "production", identity: "true", seed: "true" },
    { nodeEnv: "development", environment: "development", identity: "false", seed: "true" },
    { nodeEnv: "development", environment: "development", identity: "true", seed: "false" },
  ]) await withSeedEnvironment(values, () => seedAssessmentWorkflow(strapi as never));
  assert.deepEqual(await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $in: [...DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES] } }), []);
});

test("assessment workflow seed is idempotent and preserves controls and Phase 3 fixtures", async () => {
  const enabled = { nodeEnv: "development", environment: "development", identity: "true", seed: "true" };
  await withSeedEnvironment(enabled, () => seedQuestionnaireWorkflow(strapi as never));
  await withSeedEnvironment(enabled, () => seedAssessmentWorkflow(strapi as never));
  await withSeedEnvironment(enabled, () => seedAssessmentWorkflow(strapi as never));

  const riskTypes = await findBy(
    "api::csrm-risk-type.csrm-risk-type",
    { name: { $in: [...DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES] } },
    { applicableControls: true },
  );
  assert.equal(riskTypes.length, 3);
  assert.deepEqual(riskTypes.map((riskType) => riskType.name).sort(), [...DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES]);
  for (const riskType of riskTypes) {
    const name = riskType.name as keyof typeof ASSESSMENT_RISK_TYPE_SEEDS;
    const actual = ((riskType.applicableControls as Document[] | undefined) ?? [])
      .map((control) => String(control.controlNumber)).sort();
    assert.deepEqual(actual, [...ASSESSMENT_RISK_TYPE_SEEDS[name].controlNumbers].sort(), name);
  }
  assert.equal(await strapi.documents("api::csrm-control.csrm-control").count(), 2_646);
  assert.equal((await findBy("api::csrm-assessment-request.csrm-assessment-request", { requestNumber: { $eq: "RAR-DEV-QUES-001" } })).length, 1);
  assert.equal((await findBy("api::csrm-questionnaire.csrm-questionnaire", { questionnaireNumber: { $eq: "QUES-DEV-001" } })).length, 1);
});

test("assessment workflow 22-08 rerun leaves a stored Risk Type's description and applicable controls as stored (create-only), and demo's reconcile still repairs them", async () => {
  const [riskType] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Internet Exposure" } }, { applicableControls: true });
  assert.ok(riskType);
  await strapi.documents("api::csrm-risk-type.csrm-risk-type").update({
    documentId: riskType.documentId,
    data: { description: "Stale description", applicableControls: [] },
  });
  const [stale] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Internet Exposure" } }, { applicableControls: true });
  await withSeedEnvironment(
    { nodeEnv: "development", environment: "development", identity: "true", seed: "true" },
    () => seedAssessmentWorkflow(strapi as never),
  );
  const [kept] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Internet Exposure" } }, { applicableControls: true });
  assert.equal(kept.documentId, riskType.documentId);
  assert.equal(kept.description, "Stale description", "a seeded start leaves the stored description");
  assert.deepEqual(kept.applicableControls ?? [], [], "a seeded start leaves the stored applicable controls");
  assert.equal(String(kept.updatedAt), String(stale.updatedAt), "a seeded start leaves the Risk Type untouched");

  // demo's reference load (applyDemoReferenceData) calls reconcileAssessmentRiskTypes without the option: it repairs.
  assert.equal(await reconcileAssessmentRiskTypes(strapi as never), DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.length);
  const [repaired] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Internet Exposure" } }, { applicableControls: true });
  assert.equal(repaired.description, ASSESSMENT_RISK_TYPE_SEEDS["Internet Exposure"].description);
  assert.deepEqual(
    ((repaired.applicableControls as Document[] | undefined) ?? []).map((control) => String(control.controlNumber)).sort(),
    [...ASSESSMENT_RISK_TYPE_SEEDS["Internet Exposure"].controlNumbers].sort(),
  );
  assert.equal(await strapi.documents("api::csrm-control.csrm-control").count(), 2_646);
});

/* D-36 (UI-SPEC §16.3): each seeded Risk Type tells an analyst which risks it covers. */
const RISK_TYPE_DESCRIPTIONS = {
  "Internet Exposure": "Risks from services that can be reached from the internet or are hosted by an external provider, such as exposed interfaces, unpatched software and weak authentication.",
  "Personal Information Handling": "Risks from collecting, storing, using or sharing personal information, including privacy obligations, who can access the information and how long it is kept.",
  "Third-Party Dependency": "Risks from relying on an external provider for a service, such as the provider’s own security, its staff’s access to your systems and data, and the continuity of its service.",
} as const;

test("ADMIN-05 a seeded start gives each Risk Type its user-facing description", async () => {
  await withSeedEnvironment(
    { nodeEnv: "development", environment: "development", identity: "true", seed: "true" },
    () => seedAssessmentWorkflow(strapi as never),
  );
  for (const [name, description] of Object.entries(RISK_TYPE_DESCRIPTIONS)) {
    const [riskType] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: name } });
    assert.ok(riskType, `${name} is seeded`);
    assert.equal(riskType.description, description, name);
  }
});

/*
 * Phase 22 (22-08; D-04, D-06; ruling 8; T-22-20): an Admin's edits to seeded reference data survive every start. The
 * Admin renames control 5.23 and edits a seeded Risk Type's description; both seeds, run again in-process, keep both
 * edits; a control removed from the store is created again; and no seed run writes a change row (record 2: only the
 * Administration operations and 22-11's middleware write them).
 */
const CHANGE_LOG_UID = "api::csrm-configuration-change.csrm-configuration-change";
const ENABLED = { nodeEnv: "development", environment: "development", identity: "true", seed: "true" } as const;

test("22-08 in-process reruns of both seeds keep the Admin's edits to a seeded control and a seeded Risk Type", async () => {
  await withSeedEnvironment(ENABLED, () => seedAssessmentWorkflow(strapi as never));
  const control = await seededControl("5.23");
  const [riskType] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Personal Information Handling" } });
  assert.ok(riskType, "Personal Information Handling is seeded");
  const renamed = "5.23 — Our cloud services security standard";
  const described = "Our own reading: personal information we collect, hold and share.";
  try {
    await strapi.documents("api::csrm-control.csrm-control").update({ documentId: control.documentId, data: { name: renamed } });
    await strapi.documents("api::csrm-risk-type.csrm-risk-type").update({ documentId: riskType.documentId, data: { description: described } });
    const changeRows = await strapi.documents(CHANGE_LOG_UID).count();

    await seedCsrmData(strapi as never);
    await withSeedEnvironment(ENABLED, () => seedAssessmentWorkflow(strapi as never));
    await seedCsrmData(strapi as never);
    await withSeedEnvironment(ENABLED, () => seedAssessmentWorkflow(strapi as never));

    assert.equal((await seededControl("5.23")).name, renamed, "the seeds keep the Admin's control title");
    const [kept] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Personal Information Handling" } });
    assert.equal(kept?.description, described, "the seeds keep the Admin's Risk Type description");
    assert.equal(await strapi.documents(CHANGE_LOG_UID).count(), changeRows, "NO_SEED_WRITES_A_CHANGE_ROW");
  } finally {
    await restoreControl(control);
    await strapi.documents("api::csrm-risk-type.csrm-risk-type").update({ documentId: riskType.documentId, data: { description: riskType.description ?? null } });
  }
});

test("22-08 a seeded start creates a control the store no longer holds, and writes no change row", async () => {
  const control = await seededControl("5.30");
  await strapi.documents("api::csrm-control.csrm-control").delete({ documentId: control.documentId });
  assert.equal((await findBy("api::csrm-control.csrm-control", { controlNumber: { $eq: "5.30" } })).length, 0);
  assert.equal(await strapi.documents("api::csrm-control.csrm-control").count(), 2_645);
  const changeRows = await strapi.documents(CHANGE_LOG_UID).count();

  await seedCsrmData(strapi as never);
  const recreated = await seededControl("5.30");
  assert.notEqual(recreated.documentId, control.documentId, "a new record");
  for (const field of CONTROL_STORED_FIELDS) {
    assert.deepEqual(recreated[field] ?? null, control[field] ?? null, `the recreated 5.30 carries the seeded ${field}`);
  }
  assert.equal(await strapi.documents("api::csrm-control.csrm-control").count(), 2_646);
  assert.equal(await strapi.documents(CHANGE_LOG_UID).count(), changeRows, "NO_SEED_WRITES_A_CHANGE_ROW");
});

test("22-08 reconcileAssessmentRiskTypes with createOnly returns the seeded name count and changes nothing stored; without it, it updates (demo)", async () => {
  await withSeedEnvironment(ENABLED, () => seedAssessmentWorkflow(strapi as never));
  const [riskType] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Third-Party Dependency" } });
  assert.ok(riskType, "Third-Party Dependency is seeded");
  await strapi.documents("api::csrm-risk-type.csrm-risk-type").update({ documentId: riskType.documentId, data: { description: "Edited" } });
  const [edited] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Third-Party Dependency" } });
  const changeRows = await strapi.documents(CHANGE_LOG_UID).count();

  assert.equal(await reconcileAssessmentRiskTypes(strapi as never, { createOnly: true }), DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.length);
  const [kept] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Third-Party Dependency" } });
  assert.equal(kept?.description, "Edited", "createOnly changes nothing stored");
  assert.equal(String(kept?.updatedAt), String(edited?.updatedAt), "createOnly leaves the Risk Type untouched");

  assert.equal(await reconcileAssessmentRiskTypes(strapi as never), DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.length);
  const [reconciled] = await findBy("api::csrm-risk-type.csrm-risk-type", { name: { $eq: "Third-Party Dependency" } });
  assert.equal(reconciled?.description, ASSESSMENT_RISK_TYPE_SEEDS["Third-Party Dependency"].description, "demo's reconcile updates");
  assert.equal(await strapi.documents(CHANGE_LOG_UID).count(), changeRows, "NO_SEED_WRITES_A_CHANGE_ROW");
});
