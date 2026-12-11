import assert from "node:assert/strict";
import test from "node:test";
import { exportCsv, literalText } from "../src/lms/admin/exports/csv";
import { exportXlsx, UTC_HEADER_NOTE, UTC_INSTANT_FORMAT } from "../src/lms/admin/exports/xlsx";
import { EXPORT_HEADERS, fixedRow, type ExportKind } from "../src/lms/admin/exports/projection";
import { XLSX_CELL_MAX_LENGTH } from "../src/csrm/spreadsheets/xlsx-writer";
import { readExportCsv, readExportWorkbook, readSheetXml } from "./helpers/export-files";
import { readZipDirectory, readZipEntry } from "../src/csrm/files/zip-archive";

const refusal = (code: string) => (error: any) => error.code === code || String(error.message).includes(code);
const names = { roster: "Roster", gradebook: "Gradebook", results: "Results" };
for (const kind of ["roster", "gradebook", "results"] as const) test(`${kind}: fixed columns, sheet, empty and typed round-trip`, async () => {
  assert.deepEqual(readExportCsv(exportCsv(kind, [])), [[...EXPORT_HEADERS[kind]]]);
  const empty = await readExportWorkbook(await exportXlsx(kind, []));
  assert.equal(empty[0].name, names[kind]);
  assert.equal(empty[0].rows[0][0], UTC_HEADER_NOTE);
  assert.deepEqual(empty[0].rows[1], [...EXPORT_HEADERS[kind]]);
  assert.equal(empty[0].rows.length, 2);
  const row = fixedRow(kind, { studentName: 'Learner, "quoted"\nsecond line', studentId: "a".repeat(24), score: 7.6, maxScore: 100,
    dueAt: "2026-12-01T23:59:59.123Z", submittedAt: "2026-12-02T00:00:00.001Z", publishedAt: "2026-12-01T00:00:00.999Z", feedback: "=SUM(1,2)", ignored: "PRIVATE_SENTINEL" });
  const csv = readExportCsv(exportCsv(kind, [row]));
  const workbook = await exportXlsx(kind, [row]);
  const cells = (await readExportWorkbook(workbook))[0].rows[2];
  for (const [i, key] of EXPORT_HEADERS[kind].entries()) {
    const value = row[key];
    assert.equal(csv[1][i], typeof value === "number" ? String(value) : literalText(value));
    if (["dueAt", "submittedAt", "publishedAt"].includes(key)) {
      assert.ok(cells[i] instanceof Date);
      assert.ok(Math.abs((cells[i] as Date).getTime() - Date.parse(String(value))) <= 1, String(key));
    } else assert.equal(cells[i] ?? "", typeof value === "number" ? value : literalText(value));
  }
  const parts = readZipDirectory(workbook).entries;
  assert.ok(parts.every(part => !/vba|externalLink|comments/i.test(part.name)));
  const xml = parts.filter(part => /\.xml(?:\.rels)?$/.test(part.name)).map(part => readZipEntry(workbook, part, { maxOutputLength: part.uncompressedSize }).toString()).join("\n");
  assert.doesNotMatch(xml, /PRIVATE_SENTINEL|<f(?:\s|>)|<hyperlink|hidden="1"|state="hidden"/);
  if (kind !== "roster") assert.ok(readSheetXml(workbook, "xl/styles.xml").includes(UTC_INSTANT_FORMAT.replace(/"/g, "&quot;")));
});

test("CSV injection, controls, quotes/newlines and BOM are literal in both formats", async () => {
  const values = ["=1+1", "+2", "-3", "@SUM(A1)", "\tplain", "\rplain", "\nplain", "\u0001plain", "\u200bplain", "\u0001=1", "  =1", "'=1", "＝1", 'a,"b"\r\nc'];
  const rows = values.map(studentName => fixedRow("roster", { studentName }));
  const bytes = exportCsv("roster", rows);
  assert.deepEqual([...bytes.subarray(0, 3)], [239, 187, 191]);
  const csv = readExportCsv(bytes);
  const workbook = (await readExportWorkbook(await exportXlsx("roster", rows)))[0];
  for (const [i, value] of values.entries()) {
    assert.equal(csv[i + 1][1], literalText(value));
    // OOXML removes XML-forbidden controls; it must retain the literal mark after removal.
    assert.equal(workbook.rows[i + 2][1], literalText(value).replace(/\u0001/g, ""));
  }
});

test("cell bounds refuse instead of truncating, including the literal mark", async () => {
  const valid = fixedRow("roster", { studentName: "x".repeat(XLSX_CELL_MAX_LENGTH) });
  assert.equal(readExportCsv(exportCsv("roster", [valid]))[1][1].length, XLSX_CELL_MAX_LENGTH);
  assert.equal((await readExportWorkbook(await exportXlsx("roster", [valid])))[0].rows[2][1]?.toString().length, XLSX_CELL_MAX_LENGTH);
  for (const text of ["x".repeat(XLSX_CELL_MAX_LENGTH + 1), "=" + "x".repeat(XLSX_CELL_MAX_LENGTH - 1)]) {
    const rows = [fixedRow("roster", { studentName: text })];
    assert.throws(() => exportCsv("roster", rows), refusal("EXPORT_CELL_TOO_LONG"));
    await assert.rejects(exportXlsx("roster", rows), refusal("EXPORT_CELL_TOO_LONG"));
  }
  for (const value of [NaN, Infinity, -Infinity]) {
    const rows = [fixedRow("gradebook", { score: value })];
    assert.throws(() => exportCsv("gradebook", rows), /finite/);
    await assert.rejects(exportXlsx("gradebook", rows), /finite/);
  }
  await assert.rejects(exportXlsx("results", [fixedRow("results", { submittedAt: "invalid" })]), /valid/);
});

test("10000 rows remain complete in both files; 10001 refuses before generation", async () => {
  const rows = Array.from({ length: 10000 }, (_, i) => fixedRow("roster", { studentId: String(i), studentName: `Learner ${i}` }));
  assert.equal(readExportCsv(exportCsv("roster", rows)).length, 10001);
  const workbook = await readExportWorkbook(await exportXlsx("roster", rows));
  assert.equal(workbook[0].rows.length, 10002);
  assert.equal(workbook[0].rows.at(-1)?.[0], "9999");
  rows.push(rows[0]);
  assert.throws(() => exportCsv("roster", rows), refusal("EXPORT_TOO_LARGE"));
  await assert.rejects(exportXlsx("roster", rows), refusal("EXPORT_TOO_LARGE"));
});
