import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { scanDecisionWrites } from "./helpers/decision-write-scan";

/*
 * Phase 17.1 code review TS-07 (D-32, D-35; record 2 "Write Discipline"): the decision-row write scan reaches every
 * form a write can take, not only a write chained straight on the uid. risk-decisions.integration.test.ts runs it over
 * apps/backend/src; these cases prove what it catches.
 */

const UID = "api::csrm-risk-decision.csrm-risk-decision";
const scan = (text: string, file = "probe.ts") => scanDecisionWrites([{ path: file, text }]);

test("a write through a variable holding the decision service, a function returning it, an arrow returning it, or a chained knex query on the table is offending (TS-07)", () => {
  const cases: Array<[string, string, string]> = [
    ["HELD_SERVICE", `const decisionRows = documentsFor("${UID}");\nawait decisionRows.update({ documentId: "x", data: {} });`, "update"],
    ["RETURNING_FUNCTION", `const DECISION_UID = "${UID}";\nfunction decisions(strapi: S): D {\n  return strapi.documents(DECISION_UID) as D;\n}\nawait decisions(strapi).delete({ documentId: "x" });`, "delete"],
    ["RETURNING_ARROW", `const DECISION_UID = "${UID}";\nconst rows = (strapi: S) => strapi.documents(DECISION_UID);\nawait rows(strapi).updateMany({});`, "updateMany"],
    ["CHAINED_KNEX", `await knex("csrm_risk_decisions")\n  .where({ id: 1 })\n  .update({ rationale: "changed" });`, "update"],
    ["KNEX_DELETE", `await strapi.db.connection("csrm_risk_decisions").where({ id: 1 }).del();`, "del"],
    ["DIRECT_CHAIN", `await strapi.documents("${UID}").delete({ documentId: "x" });`, "delete"],
    ["A_LOWER_CASE_CONSTANT", `const decisionUid = "${UID}";\nawait strapi.db.query(decisionUid).deleteMany({});`, "deleteMany"],
    ["A_CONSTANT_ALIAS", `const DECISION_UID = "${UID}";\nconst uid = DECISION_UID;\nawait strapi.documents(uid).upsert({});`, "upsert"],
  ];
  for (const [label, text, operation] of cases) {
    assert.deepEqual(scan(text).offending, [`probe.ts: ${operation}`], label);
  }
});

test("reads and creates are not offending, and a write on another content type beside a decision read is not the decision's (TS-07)", () => {
  const text = [
    `const DECISION_UID = "${UID}";`,
    "const rows = await documents(strapi, DECISION_UID).findMany({ filters: {} });",
    "await documents(strapi, DECISION_UID).create({ data: { act: \"decide\" } });",
    "const both = { decisions: await strapi.documents(DECISION_UID).findMany({}), risk: await strapi.documents(RISK_UID).update({}) };",
    "const seen = new Set<string>();",
    "seen.delete(\"x\");",
  ].join("\n");
  assert.deepEqual(scan(text), { offending: [], operations: { "probe.ts": ["create", "findMany"] } });
  assert.deepEqual(scan("const unrelated = 1;"), { offending: [], operations: {} }, "A_FILE_NOT_NAMING_IT_IS_NOT_LISTED");
});

test("an update added through risk-register.ts's held decision service is found (TS-07's proof)", () => {
  const file = path.join("api", "csrm-risk", "services", "risk-register.ts");
  const text = readFileSync(path.resolve(process.cwd(), "src", file), "utf8");
  const binding = `const decisionRows = documentsFor("${UID}");`;
  assert.ok(text.includes(binding), "RISK_REGISTER_NO_LONGER_HOLDS_THE_DECISION_SERVICE");
  assert.deepEqual(scanDecisionWrites([{ path: file, text }]).offending, [], "THE_REGISTER_WRITES_TODAY");
  const changed = text.replace(binding, `${binding}\n  void decisionRows.update({ documentId: "x", data: { rationale: "changed" } });`);
  assert.deepEqual(scanDecisionWrites([{ path: file, text: changed }]).offending, [`${file}: update`], "THE_HELD_UPDATE_WAS_MISSED");
});
