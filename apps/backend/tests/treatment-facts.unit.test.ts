import assert from "node:assert/strict";
import test from "node:test";

import {
  TREATMENT_PROGRESS_VALUES,
  deriveTreatmentStatus,
  effectiveTreatmentProgress,
  governingTreatmentDate,
  isTreatmentApplicable,
  isTreatmentTracked,
  type TreatmentTrackingFacts,
} from "../src/csrm/treatment/treatment-facts";

/*
 * 20-02 Task 1 (D-07, D-08, D-09; G-16): the pure tracking rules. A treatment is applicable when its risk is
 * released, Treat and not withdrawn (open or closed), and tracked when it is also open. People set progress; the
 * server derives the status from it and the one governing date.
 */

const TODAY = "2026-10-01";

function facts(overrides: Partial<TreatmentTrackingFacts> = {}): TreatmentTrackingFacts {
  return {
    released: true,
    treatmentAction: "Treat",
    withdrawnAt: null,
    closureDate: null,
    treatmentProgress: "In Progress",
    treatmentStatus: "In Progress",
    treatmentResolveDate: "2026-12-01",
    targetDate: "2026-11-01",
    ...overrides,
  };
}

test("the progress vocabulary is the JDL's three title-case values", () => {
  assert.deepEqual([...TREATMENT_PROGRESS_VALUES], ["Not Started", "In Progress", "Complete"]);
  assert.ok(Object.isFrozen(TREATMENT_PROGRESS_VALUES));
});

test("a released, open Treat risk is applicable and tracked", () => {
  assert.equal(isTreatmentApplicable(facts()), true);
  assert.equal(isTreatmentTracked(facts()), true);
});

test("a released, closed Treat risk is applicable but no longer tracked", () => {
  const closed = facts({ closureDate: "2026-09-15" });
  assert.equal(isTreatmentApplicable(closed), true);
  assert.equal(isTreatmentTracked(closed), false);
});

test("an Accept risk, a risk with no action, an unreleased risk and a withdrawn risk are not applicable", () => {
  const cases: Array<[string, Partial<TreatmentTrackingFacts>]> = [
    ["Accept", { treatmentAction: "Accept" }],
    ["no action", { treatmentAction: null }],
    ["unreleased", { released: false }],
    ["withdrawn (string)", { withdrawnAt: "2026-09-01T10:00:00.000Z" }],
    ["withdrawn (Date)", { withdrawnAt: new Date("2026-09-01T10:00:00.000Z") }],
  ];
  for (const [label, overrides] of cases) {
    assert.equal(isTreatmentApplicable(facts(overrides)), false, label);
    assert.equal(isTreatmentTracked(facts(overrides)), false, label);
  }
});

test("effective progress: a set progress wins over the stored status", () => {
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: "Complete", treatmentStatus: "In Progress" }), "Complete");
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: "Not Started", treatmentStatus: "Overdue" }), "Not Started");
});

test("effective progress for an earlier release reads the stored status when it is a progress value (D-07)", () => {
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: null, treatmentStatus: "In Progress" }), "In Progress");
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: null, treatmentStatus: "Complete" }), "Complete");
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: null, treatmentStatus: "Not Started" }), "Not Started");
});

test("effective progress reads Not Started when the stored status is Overdue or empty (D-07)", () => {
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: null, treatmentStatus: "Overdue" }), "Not Started");
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: null, treatmentStatus: null }), "Not Started");
  assert.equal(effectiveTreatmentProgress({ treatmentProgress: null, treatmentStatus: "" }), "Not Started");
});

test("the governing date is the resolve date, else the target date, else null (G-16)", () => {
  assert.equal(governingTreatmentDate({ treatmentResolveDate: "2026-12-01", targetDate: "2026-11-01" }), "2026-12-01");
  assert.equal(governingTreatmentDate({ treatmentResolveDate: null, targetDate: "2026-11-01" }), "2026-11-01");
  assert.equal(governingTreatmentDate({ treatmentResolveDate: "", targetDate: "2026-11-01" }), "2026-11-01");
  assert.equal(governingTreatmentDate({ treatmentResolveDate: null, targetDate: null }), null);
});

test("derived status: a resolve date before today with progress In Progress is Overdue", () => {
  assert.equal(deriveTreatmentStatus(facts({ treatmentResolveDate: "2026-09-30" }), TODAY), "Overdue");
});

test("derived status: with no resolve date the target date governs (the fallback)", () => {
  assert.equal(deriveTreatmentStatus(facts({ treatmentResolveDate: null, targetDate: "2026-09-30" }), TODAY), "Overdue");
});

test("derived status: the resolve date overrides a past target date", () => {
  assert.equal(
    deriveTreatmentStatus(facts({ treatmentResolveDate: "2026-10-15", targetDate: "2026-09-01" }), TODAY),
    "In Progress",
  );
});

test("derived status: on the governing date itself the treatment shows its progress", () => {
  assert.equal(deriveTreatmentStatus(facts({ treatmentResolveDate: "2026-10-01" }), TODAY), "In Progress");
  assert.equal(
    deriveTreatmentStatus(facts({ treatmentResolveDate: "2026-10-01", treatmentProgress: "Not Started" }), TODAY),
    "Not Started",
  );
});

test("derived status: Complete progress is Complete even when the date has passed", () => {
  assert.equal(
    deriveTreatmentStatus(facts({ treatmentProgress: "Complete", treatmentResolveDate: "2026-01-01" }), TODAY),
    "Complete",
  );
});

test("derived status: no governing date shows the progress", () => {
  assert.equal(
    deriveTreatmentStatus(facts({ treatmentResolveDate: null, targetDate: null, treatmentProgress: "Not Started" }), TODAY),
    "Not Started",
  );
});

test("derived status: an earlier release with a stored Overdue and no progress reads from Not Started", () => {
  assert.equal(
    deriveTreatmentStatus(facts({ treatmentProgress: null, treatmentStatus: "Overdue", treatmentResolveDate: "2026-12-01" }), TODAY),
    "Not Started",
  );
  assert.equal(
    deriveTreatmentStatus(facts({ treatmentProgress: null, treatmentStatus: "Overdue", treatmentResolveDate: "2026-09-01" }), TODAY),
    "Overdue",
  );
});

test("derived status: a closed risk keeps its recorded status (D-15)", () => {
  assert.equal(
    deriveTreatmentStatus(facts({ closureDate: "2026-09-20", treatmentStatus: "Overdue", treatmentResolveDate: "2026-12-01" }), TODAY),
    "Overdue",
  );
  assert.equal(
    deriveTreatmentStatus(facts({ closureDate: "2026-09-20", treatmentStatus: "In Progress", treatmentResolveDate: "2026-01-01" }), TODAY),
    "In Progress",
  );
});

test("derived status: a closed risk with no stored status reads its effective progress", () => {
  assert.equal(
    deriveTreatmentStatus(facts({ closureDate: "2026-09-20", treatmentStatus: null, treatmentProgress: "Complete" }), TODAY),
    "Complete",
  );
  assert.equal(
    deriveTreatmentStatus(facts({ closureDate: "2026-09-20", treatmentStatus: null, treatmentProgress: null }), TODAY),
    "Not Started",
  );
});

test("derived status: a treatment that is not applicable keeps the stored value as is", () => {
  assert.equal(deriveTreatmentStatus(facts({ treatmentAction: "Accept", treatmentStatus: "Overdue", treatmentResolveDate: "2026-01-01" }), TODAY), "Overdue");
  assert.equal(deriveTreatmentStatus(facts({ released: false, treatmentStatus: null, treatmentResolveDate: "2026-01-01" }), TODAY), null);
  assert.equal(deriveTreatmentStatus(facts({ withdrawnAt: "2026-09-01T00:00:00.000Z", treatmentStatus: "In Progress" }), TODAY), "In Progress");
});

test("derived status: today must be a YYYY-MM-DD UTC calendar date", () => {
  for (const today of ["2026-10-1", "2026-13-01", "", "2026-10-01T00:00:00Z"]) {
    assert.throws(() => deriveTreatmentStatus(facts(), today), RangeError, today);
  }
  assert.throws(() => deriveTreatmentStatus(facts({ treatmentAction: "Accept" }), "2026-10-1"), RangeError);
});
