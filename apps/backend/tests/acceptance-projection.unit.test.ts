import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import path from "node:path";

import { decisionSnapshotIds, projectAcceptanceRoundSummary, projectRiskAuthority, projectViewerActs } from "../src/api/csrm-assessment/services/acceptance-projection";
import { defaultSettingValue } from "../src/csrm/configuration/configuration-settings";
import { replaceStoredSetting, resetConfigurationStore } from "../src/csrm/configuration/configuration-store";
import { DEFAULT_ROUND_CRITERIA } from "../src/csrm/configuration/round-criteria";
import { DEFAULT_RISK_APPETITE, riskAppetite, riskAppetiteFrom } from "../src/csrm/risk-scale";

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
    appetite: DEFAULT_RISK_APPETITE,
    criteria: null,
    criteriaDifferFromCurrent: false,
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
  const input = JSON.stringify({ rounds: [OPEN_ROUND], rows: [], appetite: DEFAULT_RISK_APPETITE, criteria: null, criteriaDifferFromCurrent: false, risks: [awaitingOwner(1, ZED), awaitingOwner(2, ORJAN), awaitingOwner(3, ADA)] });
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

/*
 * Phase 22 (22-07; D-11; ruling 10; G-B11): the projector reads no configuration of its own. The authority a rating needs,
 * the acts a viewer may take with their review-date previews, and who a round waits on to approve or to decide follow the
 * appetite the caller passes: the open round's criteria snapshot during a round (acceptance-rounds.ts), the appetite in
 * force otherwise (the register, between rounds). The Admin's change sits in the store throughout, so a projection that
 * read the store would answer differently.
 */
function withChangedStore(t: { after: (fn: () => void) => void }): void {
  t.after(() => resetConfigurationStore());
  const stored = defaultSettingValue("risk-appetite");
  stored.bands.High = { authority: "risk-owner", treatmentExpected: true, reviewIntervalMonths: 3 };
  stored.bands.Critical = { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 3 };
  replaceStoredSetting({ key: "risk-appetite", value: stored, version: 1, changedAt: "2026-12-06T00:00:00.000Z", changedBy: null });
  assert.equal(riskAppetite().High.authority, "risk-owner", "THE_STORE_HOLDS_THE_CHANGE");
}

const OWNER = { documentId: "user-owner", displayName: "Riley Owner" };
const APPROVER = { documentId: "user-approver", displayName: "Eve Approver" };

test("projectRiskAuthority reads the authority under the appetite passed, never the store's (D-11; ruling 10)", (t) => {
  withChangedStore(t);
  assert.deepEqual(projectRiskAuthority("High", DEFAULT_RISK_APPETITE), { kind: "risk-owner-with-executive-approval", reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true, treatmentExpected: true }, "THE_SNAPSHOT_GOVERNS");
  assert.deepEqual(projectRiskAuthority("Critical", riskAppetite()), { kind: "risk-owner-with-executive-approval", reviewIntervalMonths: 3, exception: false, executiveApproverRequired: true, treatmentExpected: true }, "THE_CURRENT_APPETITE_WHEN_PASSED");
  assert.equal(projectRiskAuthority(null, DEFAULT_RISK_APPETITE), null, "NO_RATING");
  // @ts-expect-error the appetite is required: a call with the rating alone would read the store.
  assert.throws(() => projectRiskAuthority("High"));
});

test("projectViewerActs takes the act, its allowance and its review-date preview from the appetite passed (D-11; ruling 10)", (t) => {
  withChangedStore(t);
  const risk = { documentId: "risk-1", riskNumber: "RSK-1", residualRating: "High", acceptanceState: "awaiting-owner", riskOwner: OWNER, executiveApprover: APPROVER, withdrawnAt: null, controlImplementations: [] };
  const base = { viewerId: OWNER.documentId, risk, rows: [], openRoundNumber: 1, today: "2026-11-15" };
  const [snapshot] = projectViewerActs({ ...base, appetite: DEFAULT_RISK_APPETITE });
  assert.deepEqual([snapshot.act, snapshot.allowed, snapshot.pending, snapshot.previewReviewDate], ["decide", true, true, null], "THE_OWNER'S_DECIDE_DOES_NOT_COMPLETE_HIGH_UNDER_THE_SNAPSHOT");
  const [current] = projectViewerActs({ ...base, appetite: riskAppetite() });
  assert.deepEqual([current.act, current.allowed, current.previewReviewDate], ["decide", true, "2027-02-15"], "UNDER_THE_ADMIN'S_APPETITE_THE_OWNER_COMPLETES_IN_THREE_MONTHS");
  const critical = { ...risk, documentId: "risk-2", residualRating: "Critical" };
  const owned = projectViewerActs({ ...base, risk: critical, appetite: DEFAULT_RISK_APPETITE });
  assert.deepEqual(owned.map((act) => [act.act, act.allowed]), [["propose", true]], "THE_OWNER_PROPOSES_ON_CRITICAL_UNDER_THE_SNAPSHOT");
  // @ts-expect-error the appetite is required.
  assert.throws(() => projectViewerActs(base));
});

test("the round summary counts an executive approver's approvals and decisions under the appetite passed (D-11; ruling 10)", (t) => {
  withChangedStore(t);
  const awaitingExecutive = (index: number, rating: string) => ({
    documentId: `risk-${index}`, riskNumber: `RSK-${index}`, residualRating: rating, acceptanceState: "awaiting-executive", riskOwner: OWNER, executiveApprover: APPROVER, withdrawnAt: null,
  });
  const risks = [awaitingExecutive(1, "High"), awaitingExecutive(2, "Critical")];
  const snapshot = projectAcceptanceRoundSummary({ rounds: [OPEN_ROUND], rows: [], risks, appetite: DEFAULT_RISK_APPETITE, criteria: null, criteriaDifferFromCurrent: false });
  assert.deepEqual(snapshot.waitingOn.map((entry) => [entry.person.documentId, entry.toDecide, entry.toApprove]), [["user-approver", 1, 1]], "HIGH_APPROVED_CRITICAL_DECIDED");
  const widened = riskAppetiteFrom({
    Low: { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12 },
    Moderate: { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12 },
    High: { authority: "executive-exception", treatmentExpected: true, reviewIntervalMonths: 3 },
    Critical: { authority: "executive-exception", treatmentExpected: true, reviewIntervalMonths: 3 },
  });
  const other = projectAcceptanceRoundSummary({ rounds: [OPEN_ROUND], rows: [], risks, appetite: widened, criteria: null, criteriaDifferFromCurrent: false });
  assert.deepEqual(other.waitingOn.map((entry) => [entry.person.documentId, entry.toDecide, entry.toApprove]), [["user-approver", 2, 0]], "BOTH_DECIDED_UNDER_AN_APPETITE_OF_EXCEPTIONS");
  // @ts-expect-error the appetite is required.
  assert.throws(() => projectAcceptanceRoundSummary({ rounds: [OPEN_ROUND], rows: [], risks, criteria: null, criteriaDifferFromCurrent: false }));
});

/*
 * Phase 22 (22-07 Task 3; D-11; 22-UI-SPEC §6.7): the round panel says which criteria the open round follows: the
 * versions its snapshot recorded (null for a round opened before Phase 22, and with no round open) and whether they now
 * evaluate differently from the configuration in force (false with no round open).
 */
test("the round summary serves the open round's criteria versions and whether they differ from the configuration in force (D-11; §6.7)", () => {
  const snapshot = { ...DEFAULT_ROUND_CRITERIA, takenAt: "2026-11-10T01:00:00.000Z", appetite: { ...DEFAULT_ROUND_CRITERIA.appetite, version: 2 }, scale: { ...DEFAULT_ROUND_CRITERIA.scale, version: 1 } };
  const open = projectAcceptanceRoundSummary({ rounds: [OPEN_ROUND], rows: [], risks: [], appetite: DEFAULT_RISK_APPETITE, criteria: snapshot, criteriaDifferFromCurrent: true });
  assert.deepEqual([open.criteria, open.criteriaDifferFromCurrent], [{ takenAt: "2026-11-10T01:00:00.000Z", scaleVersion: 1, appetiteVersion: 2, reviewPolicyVersion: 0 }, true], "THE_OPEN_ROUND'S_CRITERIA");
  const unrecorded = projectAcceptanceRoundSummary({ rounds: [OPEN_ROUND], rows: [], risks: [], appetite: DEFAULT_RISK_APPETITE, criteria: null, criteriaDifferFromCurrent: true });
  assert.deepEqual([unrecorded.criteria, unrecorded.criteriaDifferFromCurrent], [null, true], "A_ROUND_BEFORE_PHASE_22_RECORDS_NONE_AND_STILL_COMPARES");
  const closed = projectAcceptanceRoundSummary({ rounds: [{ ...OPEN_ROUND, closedAt: "2026-11-12T00:00:00.000Z" }], rows: [], risks: [], appetite: DEFAULT_RISK_APPETITE, criteria: snapshot, criteriaDifferFromCurrent: true });
  assert.deepEqual([closed.criteria, closed.criteriaDifferFromCurrent], [null, false], "NO_ROUND_OPEN");
});

test("projectRiskAuthority serves the treatment expectation of the appetite passed (D-14)", () => {
  assert.equal(projectRiskAuthority("Moderate", DEFAULT_RISK_APPETITE)?.treatmentExpected, false, "MODERATE_UNDER_DECISION_8");
  assert.equal(projectRiskAuthority("High", DEFAULT_RISK_APPETITE)?.treatmentExpected, true, "HIGH_UNDER_DECISION_8");
  const expecting = riskAppetiteFrom({
    Low: { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12 },
    Moderate: { authority: "risk-owner", treatmentExpected: true, reviewIntervalMonths: 12 },
    High: { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 6 },
    Critical: { authority: "executive-exception", treatmentExpected: true, reviewIntervalMonths: 3 },
  });
  assert.equal(projectRiskAuthority("Moderate", expecting)?.treatmentExpected, true, "MODERATE_UNDER_THE_ADMIN'S_APPETITE");
});
