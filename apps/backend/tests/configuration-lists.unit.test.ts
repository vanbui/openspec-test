import assert from "node:assert/strict";
import test from "node:test";

import {
  LIST_LABEL_MAX_LENGTH,
  checkRequestListValues,
  findLabelClash,
  listLabelKey,
  movePosition,
  normaliseListLabel,
  reinstateDivisionCascade,
  retireDivisionCascade,
  type BusinessUnitEntry,
  type DivisionEntry,
} from "../src/csrm/configuration/request-lists";

/*
 * Phase 22 (D-19; 22-UI-SPEC orchestrator amendment 1): the division and business unit lists' label rules, the request
 * field rule and the division cascade, proven as one pure module before any schema exists (22-02). The fixture uses
 * the seeded requests' values (seed-request-details.ts): Technology with Enterprise DevSecOps Services and Security
 * Operations; Customer and Digital with Digital Services.
 */

const unit = (id: string, label: string, position: number, isActive = true, retiredWithDivision = false): BusinessUnitEntry => ({ id, label, position, isActive, retiredWithDivision });

function lists(): DivisionEntry[] {
  return [
    {
      id: "d-tech", label: "Technology", position: 0, isActive: true,
      businessUnits: [
        unit("u-devsecops", "Enterprise DevSecOps Services", 0),
        unit("u-secops", "Security Operations", 1),
        unit("u-legacy", "Mainframe Services", 2, false),
      ],
    },
    {
      id: "d-cad", label: "Customer and Digital", position: 1, isActive: true,
      businessUnits: [unit("u-digital", "Digital Services", 0)],
    },
    {
      id: "d-old", label: "Corporate Services", position: 2, isActive: false,
      businessUnits: [unit("u-payroll", "Payroll", 0, false, true)],
    },
  ];
}

test("labels compare case-insensitively with collapsed whitespace, bounded to 100 characters", () => {
  assert.equal(LIST_LABEL_MAX_LENGTH, 100);
  assert.equal(listLabelKey("  Customer   and Digital "), listLabelKey("customer and digital"));
  assert.equal(listLabelKey("Customer\tand\nDigital"), "customer and digital");
  assert.equal(normaliseListLabel("  Customer   and Digital "), "Customer and Digital");
  assert.equal(normaliseListLabel(""), null);
  assert.equal(normaliseListLabel("   "), null);
  assert.equal(normaliseListLabel("x".repeat(101)), null);
  assert.equal(normaliseListLabel(` ${"x".repeat(100)} `), "x".repeat(100));
  assert.equal(normaliseListLabel(null), null);
  assert.equal(normaliseListLabel(7), null);
  // `toLowerCase()`, never a locale's: the dotted capital I folds the same on every host.
  assert.equal(listLabelKey("İT Services"), "İT Services".toLowerCase());
});

test("a label clash is found among divisions, or within one division's units only", () => {
  const divisions = lists();
  const [technology, customer] = divisions;
  assert.equal(findLabelClash(divisions, "technology")?.id, "d-tech");
  assert.equal(findLabelClash(divisions, "  TECHNOLOGY ")?.id, "d-tech");
  assert.equal(findLabelClash(divisions, "technology", "d-tech"), null, "an entry never clashes with itself");
  assert.equal(findLabelClash(divisions, "corporate services")?.id, "d-old", "a retired entry still holds its label");
  assert.equal(findLabelClash(divisions, "Finance"), null);
  assert.equal(findLabelClash(technology.businessUnits, "Security Operations")?.id, "u-secops");
  assert.equal(findLabelClash(customer.businessUnits, "Security Operations"), null, "the same unit name in another division is no clash");
});

test("an unchanged stored request value is accepted though it is not on the list", () => {
  const divisions = lists();
  const stored = { division: "Legacy Ops", businessUnit: "Old Unit" };
  assert.deepEqual(checkRequestListValues({ stored, next: {}, divisions }), { ok: true, values: stored });
  assert.deepEqual(checkRequestListValues({ stored, next: { division: "Legacy Ops", businessUnit: "Old Unit" }, divisions }), { ok: true, values: stored });
  assert.deepEqual(checkRequestListValues({ stored, next: { division: " legacy  ops", businessUnit: "OLD UNIT" }, divisions }), { ok: true, values: stored }, "equal by key keeps the stored text");
  const retired = { division: "Corporate Services", businessUnit: "Payroll" };
  assert.deepEqual(checkRequestListValues({ stored: retired, next: { division: "Corporate Services", businessUnit: "Payroll" }, divisions }), { ok: true, values: retired }, "a retired recorded value stays");
});

test("a new value must name an active entry and is returned as the list's label", () => {
  const divisions = lists();
  const none = { division: null, businessUnit: null };
  assert.deepEqual(checkRequestListValues({ stored: none, next: { division: "technology" }, divisions }), { ok: true, values: { division: "Technology", businessUnit: null } });
  assert.deepEqual(checkRequestListValues({ stored: none, next: { division: "technology", businessUnit: "security  operations" }, divisions }), { ok: true, values: { division: "Technology", businessUnit: "Security Operations" } });
  assert.deepEqual(checkRequestListValues({ stored: none, next: { division: "Finance" }, divisions }), { ok: false, reason: "DIVISION_NOT_ON_LIST", field: "division" });
  assert.deepEqual(checkRequestListValues({ stored: none, next: { division: "Corporate Services" }, divisions }), { ok: false, reason: "DIVISION_NOT_ON_LIST", field: "division" }, "a retired division");
  assert.deepEqual(checkRequestListValues({ stored: none, next: { division: 7 as unknown as string }, divisions }), { ok: false, reason: "DIVISION_NOT_ON_LIST", field: "division" }, "a non-text division");
  assert.deepEqual(checkRequestListValues({ stored: none, next: { division: "Technology", businessUnit: "Digital Services" }, divisions }), { ok: false, reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" }, "a unit from another division");
  assert.deepEqual(checkRequestListValues({ stored: none, next: { division: "Technology", businessUnit: "Mainframe Services" }, divisions }), { ok: false, reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" }, "a retired unit");
  assert.deepEqual(checkRequestListValues({ stored: none, next: { businessUnit: "Digital Services" }, divisions }), { ok: false, reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" }, "a unit with no division");
  const legacy = { division: "Legacy Ops", businessUnit: null };
  assert.deepEqual(checkRequestListValues({ stored: legacy, next: { businessUnit: "Security Operations" }, divisions }), { ok: false, reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" }, "a new unit under an off-list division");
  const recorded = { division: "Technology", businessUnit: "Enterprise DevSecOps Services" };
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { businessUnit: "Security Operations" }, divisions }), { ok: true, values: { division: "Technology", businessUnit: "Security Operations" } }, "a new unit inside the stored division");
});

test("a changed division re-checks the unit it carries", () => {
  const divisions = lists();
  const recorded = { division: "Customer and Digital", businessUnit: "Digital Services" };
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: "Technology" }, divisions }), { ok: false, reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" });
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: "Technology", businessUnit: null }, divisions }), { ok: true, values: { division: "Technology", businessUnit: null } });
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: "Technology", businessUnit: "Security Operations" }, divisions }), { ok: true, values: { division: "Technology", businessUnit: "Security Operations" } });
});

test("null or empty clears a value", () => {
  const divisions = lists();
  const recorded = { division: "Technology", businessUnit: "Security Operations" };
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: null, businessUnit: null }, divisions }), { ok: true, values: { division: null, businessUnit: null } });
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: "  ", businessUnit: "" }, divisions }), { ok: true, values: { division: null, businessUnit: null } });
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { businessUnit: null }, divisions }), { ok: true, values: { division: "Technology", businessUnit: null } });
  assert.deepEqual(checkRequestListValues({ stored: { division: null, businessUnit: null }, next: { division: null }, divisions: [] }), { ok: true, values: { division: null, businessUnit: null } });
});

/*
 * 22 review LW-06 (ruling "Name businessUnit"): clearing the division while the body leaves the unit out would keep a unit
 * with no division, so the refusal names the field whose value is off every list, `businessUnit`, and the web's AA2 row
 * words it at that field as "Choose a division first." (refusal-copy.ts requestListFieldRefusal).
 */
test("clearing the division while keeping the unit is refused at businessUnit, the field whose value no list holds (22 review LW-06)", () => {
  const divisions = lists();
  const recorded = { division: "Technology", businessUnit: "Security Operations" };
  const refused = { ok: false, reason: "BUSINESS_UNIT_NOT_ON_LIST", field: "businessUnit" };
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: null }, divisions }), refused, "THE_UNIT_LEFT_OUT");
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: "" }, divisions }), refused, "A_BLANK_DIVISION");
  assert.deepEqual(checkRequestListValues({ stored: recorded, next: { division: null, businessUnit: "Security Operations" }, divisions }), refused, "THE_UNIT_SENT_AGAIN");
});

test("retiring a division retires only its active units, and reinstating it restores only those", () => {
  const units = [
    unit("A", "Enterprise DevSecOps Services", 0),
    unit("B", "Mainframe Services", 1, false),
    unit("C", "Security Operations", 2),
  ];
  assert.deepEqual(retireDivisionCascade(units), ["A", "C"]);
  assert.deepEqual(retireDivisionCascade([unit("A", "Enterprise DevSecOps Services", 0), unit("B", "Mainframe Services", 1, false)]), ["A"]);
  const afterRetire = [
    unit("A", "Enterprise DevSecOps Services", 0, false, true),
    unit("B", "Mainframe Services", 1, false, false),
    unit("C", "Security Operations", 2, false, true),
  ];
  assert.deepEqual(reinstateDivisionCascade(afterRetire), ["A", "C"]);
  assert.deepEqual(retireDivisionCascade([]), []);
  assert.deepEqual(reinstateDivisionCascade([unit("B", "Mainframe Services", 1, false)]), []);
});

test("moving an entry renumbers the active entries 0..n-1", () => {
  const entries = [
    { id: "a", label: "A", position: 0, isActive: true },
    { id: "b", label: "B", position: 1, isActive: true },
    { id: "x", label: "X", position: 2, isActive: false },
    { id: "c", label: "C", position: 5, isActive: true },
  ];
  assert.deepEqual(movePosition(entries, "c", 0), [{ id: "c", position: 0 }, { id: "a", position: 1 }, { id: "b", position: 2 }], "up to the top");
  assert.deepEqual(movePosition(entries, "a", 1), [{ id: "b", position: 0 }, { id: "a", position: 1 }, { id: "c", position: 2 }], "down one");
  assert.deepEqual(movePosition(entries, "a", 9), [{ id: "b", position: 0 }, { id: "c", position: 1 }, { id: "a", position: 2 }], "past the end clamps to the end");
  assert.deepEqual(movePosition(entries, "b", 1), [{ id: "a", position: 0 }, { id: "b", position: 1 }, { id: "c", position: 2 }], "in place renumbers");
  assert.equal(movePosition(entries, "x", 0), null, "a retired entry is not ordered");
  assert.equal(movePosition(entries, "missing", 0), null);
  assert.equal(movePosition(entries, "a", -1), null);
  assert.equal(movePosition(entries, "a", 1.5), null);
});
