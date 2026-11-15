import "./helpers/docx/answer-marking.test";
import "./helpers/docx/contract.test";
import "./helpers/docx/extract.test";
import "./helpers/docx/index.test";
import "./helpers/docx/markers.test";
import "./helpers/docx/structure.test";
import "./helpers/docx/xml.test";
import "./helpers/docx/zip-reader.test";
import "./helpers/docx/docx-writer.test";
import "./helpers/docx/build-fixtures.test";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ommlToLatex } from "../src/lms/docx/enrich/omml-to-latex";
test("external XML declarations are refused and conversion restores the platform", () => {
  const runtime = require("saxon-js"); const platform = runtime.getPlatform(); const read = platform.readFile;
  assert.equal(ommlToLatex('<!DOCTYPE x [<!ENTITY y SYSTEM "file:///nonexistent">]><x>&y;</x>').latex, null);
  assert.equal(ommlToLatex("<broken").latex, null);
  assert.equal(platform.readFile, read);
  assert.ok(ommlToLatex('<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>x</m:t></m:r></m:oMath>').latex);
});

test("transform runs with external reads, HTTP and writes disabled", () => {
  const runtime = require("saxon-js");
  const original = runtime.transform;
  const platform = runtime.getPlatform();
  const names = ["readFile", "resource", "resourcePromise", "makeHttpRequest", "writeFileAsync", "writeFileSync"];
  const saved = names.map(name => platform[name]);
  try {
    runtime.transform = () => {
      for (const name of names) assert.throws(() => platform[name]("https://example.test/blocked"), /External resources are disabled/);
      return { principalResult: '<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math>' };
    };
    assert.equal(ommlToLatex('<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"/>').latex, "x");
  } finally { runtime.transform = original; }
  names.forEach((name, index) => assert.equal(platform[name], saved[index]));
});
