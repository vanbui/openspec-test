import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import path from "node:path";

import { decisionSnapshotIds, projectAcceptanceRoundSummary } from "../src/api/csrm-assessment/services/acceptance-projection";

/*
 * Phase 17.1 (D-22, D-47; code review BW-12; Nyquist validation): who an open acceptance round waits on is served in
 * one fixed order. The analyst's round summary sorts the waiting people by display name in the `en` collation and then
 * by documentId, never in the host's locale, so every Strapi instance serves the same list whatever its locale. The
 * names and their orders below are literals (D-67), never computed the way the module computes them.
 */

type Json = Record<string, unknown>;

const OPEN_ROUND = { number: 1, openedAt: "2026-11-10T01:00:00.000Z", closedAt: null };

/* An active risk that waits on its owner in the open round. */
function awaitingOwner(index: number, owner: { documentId: string; displayName: string }): Json {
  return { documentId: `risk-${index}`, riskNumber: `RSK-2026-PROJ${index}`, residualRating: "Moderate", acceptanceState: "awaiting-owner", riskOwner: owner, withdrawnAt: null };
}

const ZED = { documentId: "user-zed", displayName: "Zed Ekström" };
const ORJAN = { documentId: "user-orjan", displayName: "Örjan Lind" };
const ADA = { documentId: "user-ada", displayName: "Ada Berg" };

test("who an open round waits on reads in the en collation and then by documentId: Ada, Örjan, Zed, and two people of one name by their ids (BW-12)", () => {
  const summary = projectAcceptanceRoundSummary({
    rounds: [OPEN_ROUND],
    rows: [],
    risks: [
      awaitingOwner(1, ZED),
      awaitingOwner(2, { documentId: "user-sam-b", displayName: "Sam Lee" }),
      awaitingOwner(3, ORJAN),
      awaitingOwner(4, ADA),
      awaitingOwner(5, { documentId: "user-sam-a", displayName: "Sam Lee" }),
      awaitingOwner(6, ZED),
    ],
  });
  assert.deepEqual(summary.waitingOn.map((entry) => [entry.person.documentId, entry.toDecide, entry.toApprove]), [
    ["user-ada", 1, 0],
    ["user-orjan", 1, 0],
    ["user-sam-a", 1, 0],
    ["user-sam-b", 1, 0],
    ["user-zed", 2, 0],
  ], "WAITING_ON_ORDER");
});

/*
 * The host's locale is simulated in a fresh process, so the module reads it from its first load: the default collation
 * of Intl.Collator and String.prototype.localeCompare becomes Swedish, where "Ö" sorts after "Z" (in `en` it sorts with
 * "O"). LC_ALL and LANG say the same for a POSIX host. The child first proves the host collation really is Swedish, so
 * the test cannot pass vacuously, and only then loads the compiled projection.
 */
test("a Strapi host in a Swedish locale serves the same waiting order as an en host: Örjan before Zed (BW-12)", () => {
  const compiled = JSON.stringify(path.resolve(__dirname, "..", "src", "api", "csrm-assessment", "services", "acceptance-projection.js"));
  const input = JSON.stringify({ rounds: [OPEN_ROUND], rows: [], risks: [awaitingOwner(1, ZED), awaitingOwner(2, ORJAN), awaitingOwner(3, ADA)] });
  const script = [
    "const HOST = 'sv-SE';",
    "const NativeCollator = Intl.Collator;",
    "function HostCollator(locales, options) { return new NativeCollator(locales === undefined ? HOST : locales, options); }",
    "HostCollator.prototype = NativeCollator.prototype;",
    "HostCollator.supportedLocalesOf = NativeCollator.supportedLocalesOf.bind(NativeCollator);",
    "Intl.Collator = HostCollator;",
    "const nativeLocaleCompare = String.prototype.localeCompare;",
    "String.prototype.localeCompare = function (that, locales, options) { return nativeLocaleCompare.call(this, that, locales === undefined ? HOST : locales, options); };",
    "const names = ['Zed Ekström', 'Örjan Lind'];",
    "const host = [...names].sort((left, right) => left.localeCompare(right));",
    "const hostCollator = [...names].sort(new Intl.Collator().compare);",
    `const summary = require(${compiled}).projectAcceptanceRoundSummary(${input});`,
    "process.stdout.write(JSON.stringify({ host, hostCollator, waitingOn: summary.waitingOn.map((entry) => entry.person.displayName) }));",
  ].join("\n");
  const output = execFileSync(process.execPath, ["-e", script], {
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "sv_SE.UTF-8", LANG: "sv_SE.UTF-8" },
  });
  const result = JSON.parse(output) as { host: string[]; hostCollator: string[]; waitingOn: string[] };
  assert.deepEqual(result.host, ["Zed Ekström", "Örjan Lind"], "THE_HOST_LOCALE_COMPARE_IS_NOT_SWEDISH");
  assert.deepEqual(result.hostCollator, ["Zed Ekström", "Örjan Lind"], "THE_HOST_COLLATOR_IS_NOT_SWEDISH");
  assert.deepEqual(result.waitingOn, ["Ada Berg", "Örjan Lind", "Zed Ekström"], "THE_WAITING_ORDER_FOLLOWS_THE_HOST_LOCALE");
});

/*
 * BR-02 (17.2-REVIEW.md): a 17.1 decision snapshot names its information system and asset by documentId, so the
 * comparison's one batched lookup must collect them beside the people and controls, or the earlier record reads unnamed.
 */
test("decisionSnapshotIds collects the snapshots' people, controls, information systems and assets, once each (BR-02)", () => {
  const rows = [
    { row: { snapshot: {
      riskOwner: "user-owner", executiveApprover: "user-approver", treatmentOwner: null,
      informationSystemImpacted: "system-ledger", informationAssetImpacted: "asset-bank-details",
      controlImplementations: [{ documentId: "ci-1", control: "control-mfa", controlOwner: "user-control-owner" }],
    } } },
    { row: { snapshot: { riskOwner: "user-owner", informationSystemImpacted: "system-gateway", informationAssetImpacted: "asset-bank-details", controlImplementations: [] } } },
    { row: { snapshot: { informationSystemImpacted: "", informationAssetImpacted: null } } },
    { row: { snapshot: null } },
  ];
  assert.deepEqual(decisionSnapshotIds(rows as never), {
    people: ["user-owner", "user-approver", "user-control-owner"],
    controls: ["control-mfa"],
    systems: ["system-ledger", "system-gateway"],
    assets: ["asset-bank-details"],
  });
});
