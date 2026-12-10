import assert from "node:assert/strict";
import test from "node:test";
import { ImportFileError, parseImport } from "../src/lms/admin/imports/parse";
import { IMPORT_MAX_BYTES, IMPORT_TEMPLATES, type ImportKind } from "../src/lms/admin/imports/templates";
const id = "a".repeat(24);
const base: Record<ImportKind, Record<string, string>> = {
  STUDENTS: { studentKey: "s1", firstName: "Ana", lastName: "Li", email: "ana@example.test", campusId: id },
  FAMILIES: { familyKey: "f1", childKey: "c1", guardianFirstName: "Pat", guardianLastName: "Li", guardianEmail: "pat@example.test", relationship: "PARENT", campusId: id, privacyNoticeVersion: "2026-01", childFirstName: "Ana", childLastName: "Li", dateOfBirth: "2016-01-01", yearLevel: "Y5", AI_MARKING: "true", MEDIA: "false", COMMUNICATION: "true" },
  CLASSES: { classKey: "c1", className: "Maths", subjectLevelId: id, academicPeriodId: id, campusId: id },
};
const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
function csv(kind: ImportKind, extra: Record<string, string> = {}, count = 1) {
  const values = { ...base[kind], ...extra }, headers = Object.keys(values);
  return headers.join(",") + "\n" + Array.from({ length: count }, () => headers.map(h => quote(values[h])).join(",")).join("\n");
}
const read = (kind: ImportKind, source: string) => parseImport(kind, Buffer.from(source));
const error = (code: string) => (e: unknown) => e instanceof ImportFileError && e.code === code;
const codes = (kind: ImportKind, extra: Record<string, string>) => read(kind, csv(kind, extra)).rows[0].errors.map(e => e.code);

test("exact §7 header vocabulary, all optional headers and normalized values", () => {
  assert.deepEqual(IMPORT_TEMPLATES.STUDENTS.required, ["studentKey", "firstName", "lastName", "email", "campusId"]);
  assert.deepEqual(IMPORT_TEMPLATES.STUDENTS.optional, ["dateOfBirth", "yearLevel", "daySchool", "contactPhone", "guardianName", "guardianEmail", "guardianPhone", "subjectIds"]);
  assert.deepEqual(IMPORT_TEMPLATES.FAMILIES.required, ["familyKey", "childKey", "guardianFirstName", "guardianLastName", "guardianEmail", "relationship", "campusId", "privacyNoticeVersion", "childFirstName", "childLastName", "dateOfBirth", "yearLevel", "AI_MARKING", "MEDIA", "COMMUNICATION"]);
  assert.deepEqual(IMPORT_TEMPLATES.FAMILIES.optional, ["guardianPhone", "childEmail", "daySchool", "subjectIds"]);
  assert.deepEqual(IMPORT_TEMPLATES.CLASSES.required, ["classKey", "className", "subjectLevelId", "academicPeriodId", "campusId"]);
  assert.deepEqual(IMPORT_TEMPLATES.CLASSES.optional, ["description", "startDate", "endDate", "classDayTime", "zoomLink", "tutorIds"]);
  for (const kind of Object.keys(base) as ImportKind[]) {
    const extra = Object.fromEntries(IMPORT_TEMPLATES[kind].optional.map(h => [h, ""]));
    assert.deepEqual(read(kind, csv(kind, extra)).rows[0].errors, []);
  }
  const row = read("STUDENTS", csv("STUDENTS", { firstName: '  Ána  "A", B  ', email: " ANA@EXAMPLE.TEST " })).rows[0];
  assert.equal(row.values.firstName, 'Ána  "A", B'); assert.equal(row.values.email, "ana@example.test");
  assert.equal(read("FAMILIES", csv("FAMILIES")).rows[0].values.MEDIA, false);
});
test("50, 500 and 501 rows; no blank records skipped; header-only/empty refused", () => {
  for (const n of [50, 500]) { const rows = read("STUDENTS", csv("STUDENTS", {}, n)).rows; assert.equal(rows.length, n); assert.equal(rows[n - 1].rowNumber, n); }
  assert.throws(() => read("STUDENTS", csv("STUDENTS", {}, 501)), error("TOO_MANY_ROWS"));
  for (const source of ["", IMPORT_TEMPLATES.STUDENTS.required.join(",")]) assert.throws(() => read("STUDENTS", source), error("NO_DATA"));
  assert.throws(() => read("STUDENTS", csv("STUDENTS") + "\n\n"), error("CSV"));
});
test("exact unique known headers, no password/Role/display-name columns", () => {
  for (const source of [csv("STUDENTS").replace("studentKey", "unknown"), csv("STUDENTS").replace("firstName", "email"),
    ...["password", "Role", "campus"].map(h => csv("STUDENTS", { [h]: "bad" }))]) assert.throws(() => read("STUDENTS", source), error("HEADERS"));
  assert.throws(() => read("STUDENTS", csv("STUDENTS").replace('"Ana"', '"Ana')), error("CSV"));
});
test("fatal UTF8, optional BOM, CRLF, safe errors", () => {
  assert.throws(() => parseImport("STUDENTS", Buffer.from([0xc3, 0x28])), error("UTF8"));
  assert.equal(read("STUDENTS", '\ufeff' + csv("STUDENTS").replace(/\n/g, "\r\n")).rows[0].action, "CREATE");
  try { read("STUDENTS", csv("STUDENTS").replace('"Ana"', '"secret')); } catch (e) { assert.equal(String(e).includes("secret"), false); }
});
test("byte bound checked before decode and 1000/1001 raw cell bounds", () => {
  // A structurally valid CSV can reach exactly 2 MiB while respecting every allocation bound.
  const headers = [...IMPORT_TEMPLATES.STUDENTS.required, ...IMPORT_TEMPLATES.STUDENTS.optional];
  const records = Array.from({ length: 500 }, () => headers.map(h => base.STUDENTS[h] ?? ""));
  const render = () => headers.join(",") + "\n" + records.map(row => row.join(",")).join("\n");
  let remaining = IMPORT_MAX_BYTES - Buffer.byteLength(render());
  for (const record of records) for (const h of ["daySchool", "guardianName", "guardianPhone", "contactPhone", "guardianEmail"]) {
    const size = Math.min(remaining, 1000); record[headers.indexOf(h as typeof headers[number])] = "a".repeat(size); remaining -= size;
  }
  assert.equal(remaining, 0); const bounded = render(); assert.equal(Buffer.byteLength(bounded), IMPORT_MAX_BYTES);
  assert.equal(read("STUDENTS", bounded).rows.length, 500);
  assert.throws(() => read("STUDENTS", csv("STUDENTS") + "\n" + ",".repeat(100_000)), error("CSV"));
  const exact = Buffer.alloc(IMPORT_MAX_BYTES, 0x61);
  assert.throws(() => parseImport("STUDENTS", exact), e => e instanceof ImportFileError && e.code !== "FILE_TOO_LARGE");
  assert.throws(() => parseImport("STUDENTS", Buffer.alloc(IMPORT_MAX_BYTES + 1)), error("FILE_TOO_LARGE"));
  assert.equal(read("STUDENTS", csv("STUDENTS", { daySchool: "a".repeat(1000) })).rows.length, 1);
  assert.throws(() => read("STUDENTS", csv("STUDENTS", { daySchool: "a".repeat(1001) })), error("CELL_TOO_LONG"));
});
test("only CLASSES description allows LF/CRLF; lone CR/control refused before trimming", () => {
  for (const newline of ["\n", "\r\n"]) {
    const row = read("CLASSES", csv("CLASSES", { description: `one${newline}two` })).rows[0];
    assert.equal(row.values.description, "one\ntwo"); assert.deepEqual(row.errors, []);
    for (const kind of Object.keys(base) as ImportKind[]) for (const header of [...IMPORT_TEMPLATES[kind].required, ...IMPORT_TEMPLATES[kind].optional]) {
      if (kind === "CLASSES" && header === "description") continue;
      assert.ok(codes(kind, { [header]: `one${newline}two` }).includes("CONTROL_CHARACTER"), `${kind}.${header}`);
    }
  }
  for (const control of ["\r", "\t", "\0", "\x7f", "\x85", "\u2028", "\u2029"]) assert.ok(codes("CLASSES", { description: `${control}text` }).includes("CONTROL_CHARACTER"));
});
test("formula prefixes, keys, booleans, real dates, enums and document-id lists", () => {
  for (const prefix of ["=", "+", "-", "@", "  ="]) assert.ok(codes("STUDENTS", { firstName: prefix + "payload" }).includes("FORMULA_PREFIX"));
  for (const value of ["TRUE", "1", "yes", ""]) assert.ok(codes("FAMILIES", { MEDIA: value }).includes("BOOLEAN"));
  for (const value of ["2026-02-30", "1/1/2016", "2026-1-01"]) assert.ok(codes("STUDENTS", { dateOfBirth: value }).includes("DATE"));
  assert.ok(codes("STUDENTS", { studentKey: "a".repeat(65) }).includes("KEY_LENGTH"));
  for (const value of ["123", "1".repeat(24), "Campus name"]) assert.ok(codes("STUDENTS", { campusId: value }).includes("DOCUMENT_ID"));
  assert.ok(codes("STUDENTS", { yearLevel: "Y13" }).includes("ENUM"));
  assert.ok(codes("FAMILIES", { relationship: "parent" }).includes("ENUM"));
  for (const value of [id + ";", id + ";" + id, "123"]) assert.ok(codes("STUDENTS", { subjectIds: value }).includes("DOCUMENT_IDS"));
  const ids = Array.from({ length: 21 }, (_, i) => `a${String(i).padStart(23, "0")}`);
  assert.ok(!codes("STUDENTS", { subjectIds: ids.slice(0, 10).join(";") }).length);
  assert.ok(codes("STUDENTS", { subjectIds: ids.slice(0, 11).join(";") }).includes("TOO_MANY_IDS"));
  assert.ok(codes("CLASSES", { tutorIds: ids.join(";") }).includes("TOO_MANY_IDS"));
});
