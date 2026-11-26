import assert from "node:assert/strict";
import test, { after } from "node:test";

import { ALERT_DUE_SOON_WINDOW_DAYS } from "../src/csrm/insights/insight-constants";
import { deriveTreatmentDueState, TREATMENT_DUE_STATES } from "../src/csrm/insights/treatment-due-state";
import { addUtcDays, utcToday } from "../src/csrm/insights/utc-date";
import { deriveTreatmentStatus, type TreatmentTrackingFacts } from "../src/csrm/treatment/treatment-facts";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 20 D-09's oracle (research §R5, §R6; T-20-07). The one due-state rule exists twice: deriveTreatmentDueState
 * for one Risk and applyTreatmentDueStatePredicate for a list or a count, and the derived treatment status exists as
 * deriveTreatmentStatus and applyTreatmentStatusPredicate. Over a grid spanning the stage (released, under
 * assessment, partly released), the action (Treat, Accept, none), closure, withdrawal, progress (none with each
 * stored status, and each progress), the resolve date (none, yesterday, today, today + 7, today + 14, today + 15)
 * and the target date, the register's SQL lists exactly the Risks the functions give each value, with a total equal
 * to its rows, and every row carries the functions' due state and status. A later change that reads `target_date`
 * for a due figure, or drifts one form from the other, turns this red.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const MARKER = "Due state parity fixture";
const STATUS_FILTERS = ["Not Started", "In Progress", "Overdue", "Complete", "none"] as const;
const PUBLISHED_STATUSES: readonly string[] = ["Not Started", "In Progress", "Overdue", "Complete"];

type Stage = "released" | "under-assessment" | "partly-released";
type Fixture = {
  name: string;
  stage: Stage;
  treatmentAction: "Treat" | "Accept" | null;
  closureDate: string | null;
  withdrawn: boolean;
  treatmentProgress: string | null;
  treatmentStatus: string | null;
  treatmentResolveDate: string | null;
  targetDate: string | null;
};
type Created = Fixture & { documentId: string; riskNumber: string; facts: TreatmentTrackingFacts };

function factsOf(fixture: Fixture): TreatmentTrackingFacts {
  return {
    released: fixture.stage === "released",
    treatmentAction: fixture.treatmentAction,
    withdrawnAt: fixture.withdrawn ? "2026-09-01T09:00:00.000Z" : null,
    closureDate: fixture.closureDate,
    treatmentProgress: fixture.treatmentProgress,
    treatmentStatus: fixture.treatmentStatus,
    treatmentResolveDate: fixture.treatmentResolveDate,
    targetDate: fixture.targetDate,
  };
}

function grid(today: string): Fixture[] {
  const day = (offset: number) => addUtcDays(today, offset);
  const base = (name: string, changes: Partial<Fixture>): Fixture => ({
    name,
    stage: "released",
    treatmentAction: "Treat",
    closureDate: null,
    withdrawn: false,
    treatmentProgress: null,
    treatmentStatus: null,
    treatmentResolveDate: null,
    targetDate: null,
    ...changes,
  });
  const progress: ReadonlyArray<readonly [string, Partial<Fixture>]> = [
    ["no progress, no status", { treatmentProgress: null, treatmentStatus: null }],
    ["no progress, stored Not Started", { treatmentProgress: null, treatmentStatus: "Not Started" }],
    ["no progress, stored In Progress", { treatmentProgress: null, treatmentStatus: "In Progress" }],
    ["no progress, stored Overdue", { treatmentProgress: null, treatmentStatus: "Overdue" }],
    ["no progress, stored Complete", { treatmentProgress: null, treatmentStatus: "Complete" }],
    ["progress Not Started over stored Overdue", { treatmentProgress: "Not Started", treatmentStatus: "Overdue" }],
    ["progress In Progress over stored Not Started", { treatmentProgress: "In Progress", treatmentStatus: "Not Started" }],
    ["progress Complete over stored In Progress", { treatmentProgress: "Complete", treatmentStatus: "In Progress" }],
  ];
  const dates: ReadonlyArray<readonly [string, Partial<Fixture>]> = [
    ["no dates", { treatmentResolveDate: null, targetDate: null }],
    ["no resolve date, past target", { treatmentResolveDate: null, targetDate: day(-5) }],
    ["resolve yesterday", { treatmentResolveDate: day(-1), targetDate: null }],
    ["resolve today", { treatmentResolveDate: today, targetDate: null }],
    ["resolve today + 7", { treatmentResolveDate: day(7), targetDate: null }],
    ["resolve on the window's last day", { treatmentResolveDate: day(ALERT_DUE_SOON_WINDOW_DAYS), targetDate: null }],
    ["resolve the day after the window", { treatmentResolveDate: day(ALERT_DUE_SOON_WINDOW_DAYS + 1), targetDate: null }],
    ["resolve yesterday over a later target", { treatmentResolveDate: day(-1), targetDate: day(30) }],
    ["resolve later over a past target", { treatmentResolveDate: day(20), targetDate: day(-3) }],
  ];
  const fixtures: Fixture[] = [];
  for (const [progressName, progressFacts] of progress) {
    for (const [dateName, dateFacts] of dates) {
      fixtures.push(base(`released Treat open, ${progressName}, ${dateName}`, { ...progressFacts, ...dateFacts }));
    }
  }
  fixtures.push(
    base("released Treat closed, In Progress, resolve yesterday", { closureDate: day(-2), treatmentStatus: "In Progress", treatmentResolveDate: day(-1) }),
    base("released Treat closed, no status or progress, past target", { closureDate: day(-2), targetDate: day(-9) }),
    base("released Treat closed, stored Overdue", { closureDate: day(-2), treatmentStatus: "Overdue", targetDate: day(-9) }),
    base("released Accept, past target", { treatmentAction: "Accept", treatmentStatus: "In Progress", targetDate: day(-4) }),
    base("released Accept, stored Overdue", { treatmentAction: "Accept", treatmentStatus: "Overdue", treatmentResolveDate: day(-4) }),
    base("released, no action, past target", { treatmentAction: null, treatmentStatus: "Not Started", targetDate: day(-4) }),
    base("under assessment Treat, past target", { stage: "under-assessment", treatmentStatus: "In Progress", targetDate: day(-6) }),
    base("under assessment Treat, resolve yesterday", { stage: "under-assessment", treatmentStatus: "Not Started", treatmentResolveDate: day(-1) }),
    base("under assessment Treat, closed", { stage: "under-assessment", treatmentStatus: "Complete", closureDate: day(-1), targetDate: day(-6) }),
    base("under assessment Accept, past target", { stage: "under-assessment", treatmentAction: "Accept", treatmentStatus: null, targetDate: day(-6) }),
    base("under assessment, no action, stored Overdue", { stage: "under-assessment", treatmentAction: null, treatmentStatus: "Overdue", targetDate: day(10) }),
    base("partly released Treat, past target", { stage: "partly-released", treatmentStatus: "In Progress", targetDate: day(-6) }),
  );
  return fixtures;
}

async function request(pathName: string): Promise<Response> {
  const harness = await harnessPromise;
  return harness.request({ path: pathName, identity: harness.identities.analyst });
}

/** Every row the register lists for the marker and `extra`, paged to the end; the total must equal the rows. */
async function listed(extra: Record<string, string>): Promise<Array<Record<string, unknown>>> {
  const collected: Array<Record<string, unknown>> = [];
  let total = -1;
  for (let page = 1; ; page += 1) {
    const query = new URLSearchParams({ q: MARKER, sort: "riskNumber:asc", pageSize: "50", page: String(page), ...extra });
    const response = await request(`/api/v1/risks?${query}`);
    assert.equal(response.status, 200, `PARITY_PAGE_FAILED_${JSON.stringify(extra)}_${page}: ${await response.clone().text()}`);
    const body = await response.json() as { data: Array<Record<string, unknown>>; meta: { pagination: { pageCount: number; total: number } } };
    total = body.meta.pagination.total;
    collected.push(...body.data);
    if (page >= body.meta.pagination.pageCount) break;
  }
  assert.equal(collected.length, total, `PARITY_TOTAL_NOT_THE_ROWS_${JSON.stringify(extra)}`);
  return collected;
}

let seeded: Promise<{ today: string; created: Created[] }> | null = null;

function seedParityFixtures(): Promise<{ today: string; created: Created[] }> {
  seeded ??= (async () => {
    const harness = await harnessPromise;
    const workflow = await harness.seedAssessmentWorkflowFixtures();
    const requestId = await harness.createAssessmentRequestFixture({
      requestNumber: "DUE-PARITY-REQUEST-001",
      title: "Due state parity request",
      requestStatus: "under-review",
      requestor: "owner",
    });
    const draft = await harness.createAssessmentFixture({
      assessmentNumber: "ASM-DUE-PARITY-001",
      assessmentStatus: "draft",
      assessmentRequest: requestId,
    });
    const parents: Record<Stage, string> = {
      released: workflow.releaseFacts.complete,
      "under-assessment": draft,
      "partly-released": workflow.releaseFacts.approvedOnly,
    };
    const today = utcToday(new Date());
    const created: Created[] = [];
    let sequence = 0;
    for (const fixture of grid(today)) {
      sequence += 1;
      const riskNumber = `RSK-DUE-PARITY-${String(sequence).padStart(3, "0")}`;
      const data: Record<string, unknown> = {
        riskNumber,
        riskStatement: `${MARKER} ${fixture.name}`,
        ...(fixture.treatmentAction === null ? {} : { treatmentAction: fixture.treatmentAction }),
        ...(fixture.closureDate === null ? {} : { closureDate: fixture.closureDate }),
        ...(fixture.treatmentProgress === null ? {} : { treatmentProgress: fixture.treatmentProgress }),
        ...(fixture.treatmentStatus === null ? {} : { treatmentStatus: fixture.treatmentStatus }),
        ...(fixture.treatmentResolveDate === null ? {} : { treatmentResolveDate: fixture.treatmentResolveDate }),
        ...(fixture.targetDate === null ? {} : { targetDate: fixture.targetDate }),
      };
      const documentId = await harness.createRiskRegisterFixture(parents[fixture.stage], data);
      created.push({ ...fixture, documentId, riskNumber, facts: factsOf(fixture) });
    }
    // A withdrawn released Treat Risk, overdue by its resolve date: not tracked, and listed only in the Withdrawn view.
    const withdrawnFixture: Fixture = {
      name: "released Treat withdrawn, resolve yesterday",
      stage: "released",
      treatmentAction: "Treat",
      closureDate: null,
      withdrawn: true,
      treatmentProgress: "In Progress",
      treatmentStatus: "In Progress",
      treatmentResolveDate: addUtcDays(today, -1),
      targetDate: null,
    };
    const withdrawnId = await harness.createRiskRegisterFixture(parents.released, {
      riskNumber: "RSK-DUE-PARITY-WDN",
      riskStatement: `${MARKER} ${withdrawnFixture.name}`,
      treatmentAction: "Treat",
      treatmentProgress: "In Progress",
      treatmentStatus: "In Progress",
      treatmentResolveDate: withdrawnFixture.treatmentResolveDate,
      withdrawnAt: "2026-09-01T09:00:00.000Z",
      withdrawalReason: "Recorded twice under another Risk",
    });
    created.push({ ...withdrawnFixture, documentId: withdrawnId, riskNumber: "RSK-DUE-PARITY-WDN", facts: factsOf(withdrawnFixture) });
    return { today, created };
  })();
  return seeded;
}

function servedStatus(facts: TreatmentTrackingFacts, today: string): string | null {
  const derived = deriveTreatmentStatus(facts, today);
  return derived !== null && PUBLISHED_STATUSES.includes(derived) ? derived : null;
}

function inRegister(risk: Created, withdrawnView: boolean): boolean {
  return risk.stage !== "partly-released" && risk.withdrawn === withdrawnView;
}

test("the one rule's vocabulary adds not-tracked, and the grid reaches every due state and every status", async () => {
  const { today, created } = await seedParityFixtures();
  assert.deepEqual(TREATMENT_DUE_STATES, ["overdue", "due-soon", "later", "no-target-date", "complete-or-closed", "not-tracked"]);
  const visible = created.filter((risk) => inRegister(risk, false));
  for (const state of TREATMENT_DUE_STATES) {
    assert.ok(visible.some((risk) => deriveTreatmentDueState(risk.facts, today) === state), `PARITY_GRID_MISSES_${state}`);
  }
  for (const status of STATUS_FILTERS) {
    const reached = visible.some((risk) => (servedStatus(risk.facts, today) ?? "none") === status);
    assert.ok(reached, `PARITY_GRID_MISSES_STATUS_${status}`);
  }
});

test("each dueState list holds exactly the Risks deriveTreatmentDueState gives that state, with equal totals (D-09)", async () => {
  const { today, created } = await seedParityFixtures();
  const visible = created.filter((risk) => inRegister(risk, false));
  const all = await listed({});
  assert.deepEqual(all.map((row) => row.documentId), visible.map((risk) => risk.documentId), "PARITY_UNFILTERED_SCOPE");
  for (const state of TREATMENT_DUE_STATES) {
    const rows = await listed({ dueState: state });
    const expected = visible.filter((risk) => deriveTreatmentDueState(risk.facts, today) === state);
    assert.deepEqual(
      rows.map((row) => row.documentId),
      expected.map((risk) => risk.documentId),
      `PARITY_DUE_STATE_${state}: expected ${expected.map((risk) => risk.name).join("; ")}`,
    );
  }
  assert.equal(utcToday(new Date()), today, "UTC_DAY_ROLLED_OVER_DURING_TEST");
});

test("each treatmentStatus list holds exactly the Risks deriveTreatmentStatus gives that status (D-08)", async () => {
  const { today, created } = await seedParityFixtures();
  const visible = created.filter((risk) => inRegister(risk, false));
  for (const status of STATUS_FILTERS) {
    const rows = await listed({ treatmentStatus: status });
    const expected = visible.filter((risk) => (servedStatus(risk.facts, today) ?? "none") === status);
    assert.deepEqual(
      rows.map((row) => row.documentId),
      expected.map((risk) => risk.documentId),
      `PARITY_STATUS_${status}: expected ${expected.map((risk) => risk.name).join("; ")}`,
    );
  }
  assert.equal(utcToday(new Date()), today, "UTC_DAY_ROLLED_OVER_DURING_TEST");
});

test("every row carries the functions' due state and derived status, and the status sort follows the derived value", async () => {
  const { today, created } = await seedParityFixtures();
  const byId = new Map(created.map((risk) => [risk.documentId, risk]));
  for (const row of [...await listed({}), ...await listed({ state: "withdrawn" })]) {
    const risk = byId.get(String(row.documentId));
    assert.ok(risk, `PARITY_UNKNOWN_ROW_${String(row.riskNumber)}`);
    assert.equal(row.treatmentDueState, deriveTreatmentDueState(risk.facts, today), `PARITY_ROW_DUE_STATE_${risk.name}`);
    assert.equal(row.treatmentStatus, servedStatus(risk.facts, today), `PARITY_ROW_STATUS_${risk.name}`);
  }
  // A partly released parent's Risk is in neither branch, so no list ever discloses it.
  const partly = created.filter((risk) => risk.stage === "partly-released").map((risk) => risk.documentId);
  for (const state of TREATMENT_DUE_STATES) {
    const rows = await listed({ dueState: state });
    assert.equal(rows.some((row) => partly.includes(String(row.documentId))), false, `PARITY_PARTLY_RELEASED_LISTED_${state}`);
  }
  // The withdrawn view lists the withdrawn Risk as not tracked, and only under not-tracked.
  const withdrawn = created.filter((risk) => risk.withdrawn).map((risk) => risk.documentId);
  assert.deepEqual((await listed({ state: "withdrawn", dueState: "not-tracked" })).map((row) => row.documentId), withdrawn, "PARITY_WITHDRAWN_NOT_TRACKED");
  assert.deepEqual((await listed({ state: "withdrawn", dueState: "overdue" })).map((row) => row.documentId), [], "PARITY_WITHDRAWN_OVERDUE");
  // The status sort orders the derived value the row shows, never the stored column.
  // SQLite orders NULL lowest, so a Risk with no status leads an ascending sort and ends a descending one.
  for (const direction of ["asc", "desc"] as const) {
    const values = (await listed({ sort: `treatmentStatus:${direction}` })).map((row) => (row.treatmentStatus === null ? "" : String(row.treatmentStatus)));
    const ordered = [...values].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
    assert.deepEqual(values, direction === "asc" ? ordered : ordered.reverse(), `PARITY_STATUS_SORT_${direction}`);
    assert.ok(values.includes("Overdue") && values.includes("Complete"), `PARITY_STATUS_SORT_VACUOUS_${direction}`);
  }
  assert.equal(utcToday(new Date()), today, "UTC_DAY_ROLLED_OVER_DURING_TEST");
});
