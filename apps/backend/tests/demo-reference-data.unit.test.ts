import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import { DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES } from "../src/api/csrm-assessment/services/deterministic-assessment-draft-provider";
import { ASSESSMENT_RISK_TYPE_SEEDS } from "../src/bootstrap/seed-assessment-workflow";
import { applyDemoReferenceData } from "../src/iam/demo/bootstrap-cli";

type Row = { documentId: string; name?: string; controlNumber?: string; description?: string; applicableControls?: unknown };

/** Documents for Risk Types and Controls only, as the reconcile reads them. */
function fakeStrapi(controlNumbers: string[], riskTypes: Row[] = []) {
  const controls = controlNumbers.map((controlNumber, index) => ({ documentId: `control-${index}`, controlNumber }));
  const writes: { action: "create" | "update"; data: Row }[] = [];
  const documents = (uid: string) => uid === "api::csrm-control.csrm-control"
    ? { findMany: async ({ filters }: { filters: { controlNumber: { $in: string[] } } }) => controls.filter((row) => filters.controlNumber.$in.includes(row.controlNumber)) }
    : {
      findMany: async () => riskTypes,
      create: async ({ data }: { data: Row }) => { writes.push({ action: "create", data }); return { ...data, documentId: "new" }; },
      update: async ({ documentId, data }: { documentId: string; data: Row }) => { writes.push({ action: "update", data: { ...data, documentId } }); return { ...data, documentId }; },
    };
  return { strapi: { documents } as unknown as Core.Strapi, writes };
}

const required = [...new Set(Object.values(ASSESSMENT_RISK_TYPE_SEEDS).flatMap((seed) => [...seed.controlNumbers]))];

test("creates every Risk Type the deterministic draft proposes Risks for, linked to its controls", async () => {
  const { strapi, writes } = fakeStrapi(required);
  assert.deepEqual(await applyDemoReferenceData(strapi), { riskTypes: DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.length });
  assert.deepEqual(writes.map((write) => [write.action, write.data.name]), DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.map((name) => ["create", name]));
  for (const write of writes) {
    const links = write.data.applicableControls as string[];
    assert.equal(links.length, ASSESSMENT_RISK_TYPE_SEEDS[write.data.name as keyof typeof ASSESSMENT_RISK_TYPE_SEEDS].controlNumbers.length);
    assert.ok(links.every((link) => /^control-\d+$/.test(link)));
  }
});

test("a second run updates the Risk Types in place instead of adding more", async () => {
  const existing = DETERMINISTIC_ASSESSMENT_RISK_TYPE_NAMES.map((name, index) => ({ documentId: `type-${index}`, name }));
  const { strapi, writes } = fakeStrapi(required, existing);
  await applyDemoReferenceData(strapi);
  assert.deepEqual(writes.map((write) => [write.action, write.data.documentId]), existing.map((row) => ["update", row.documentId]));
});

test("refuses when the control library lacks a control a Risk Type needs", async () => {
  const { strapi, writes } = fakeStrapi(required.slice(1));
  await assert.rejects(applyDemoReferenceData(strapi), /IAM_DEMO_CONTROLS_MISSING/);
  assert.equal(writes.length, 0);
});
