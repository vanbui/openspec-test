import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_XML_TAG_WHITE_SPACE_RUN, parseXmlPart } from "../src/lms/docx/xml";

/* Platform 03-03: XMLValidator's time is quadratic in a run of white space inside a tag, so the scan refuses one first. */

const parse = (xml: string) => parseXmlPart(Buffer.from(xml), "word/document.xml");
const run = (length: number, space = " ") => space.repeat(length);

test("a long run of white space in a tag is refused at once, wherever it sits", () => {
  const huge = 4_000_000;
  const started = performance.now();
  for (const xml of [`<a b="c"${run(huge)}/>`, `<a${run(huge)}b="c"/>`, `<a b${run(huge)}="c"/>`, `<a></a${run(huge)}>`,
    `<a b="c"${run(huge, "\n")}></a>`, `<a b="c"${run(huge / 4, " ")}/>`, `<r><a b='"'${run(huge)}/></r>`]) {
    assert.throws(() => parse(xml), { code: "document-too-complex" });
  }
  assert.ok(performance.now() - started < 5_000);
});

test("a quote in the tag name cannot hide the run from the scan", () => {
  const started = performance.now();
  assert.throws(() => parse(`<a" b="c"${run(1_000_000)}"/>`));
  assert.ok(performance.now() - started < 2_000);
});

test("ordinary spacing, long values and long text still parse", () => {
  const at = run(MAX_XML_TAG_WHITE_SPACE_RUN);
  assert.ok(parse(`<a b="c"${at}d="e"${at}>${run(10_000)}</a>`));
  assert.ok(parse(`<a b="${run(10_000)}"/>`));
});
