import assert from "node:assert/strict";
import { test } from "node:test";
import { importDocx } from "../src/lms/docx/enrichment";
import { buildFormulaDocx, buildInlineImageDocx, buildUnknownKnowledgePointDocx, buildOptionImageDocx } from "../src/lms/docx/fixtures/build-fixtures";
import { ommlToLatex } from "../src/lms/docx/enrich/omml-to-latex";
import { validateTree } from "../src/lms/authoring/service";
test("equations convert locally; default enrichment is deterministic", async () => {
  const result = await importDocx(buildFormulaDocx(), {});
  assert.equal(result.payload.questions.length, 1);
  assert.equal(result.report.formulas.unresolved, 0);
  assert.equal(result.unavailable, false);
  assert.deepEqual(result.suggestions, { suggestions: [] });
  assert.match(result.payload.questions[0].body, /\\\(/);
});
test("image anchors remain visible and cannot be silently saved", async () => {
  const result = await importDocx(buildInlineImageDocx(), {});
  assert.equal(result.unresolvedImages, 1);
  assert.match(result.payload.questions[0].body, /⟦image:/);
  result.payload.moduleDocumentId = "a".repeat(24);
  assert.throws(() => validateTree(result.payload), /placeholders/);
});

import { mkdtemp, readFile, readdir, rm, writeFile, open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readDocxUpload } from "../src/lms/authoring/routes";
import { MAX_DOCX_BYTES } from "../src/lms/docx";
test("upload working copies are removed on success and parse failure; oversize input is refused", async () => {
  const input = await mkdtemp(join(process.cwd(), ".tmp", "docx-fixture-"));
  const before = (await readdir(tmpdir())).filter(name => name.startsWith("lms-docx-")).sort();
  const file = join(input, "fixture.docx");
  try {
    await writeFile(file, buildFormulaDocx());
    const result = await readDocxUpload({ filepath: file, originalFilename: "fixture.docx" }, {});
    assert.equal(result.payload.questions.length, 1);
    assert.ok((await readFile(file)).length);
    await writeFile(file, "broken zip");
    await assert.rejects(readDocxUpload({ filepath: file, originalFilename: "fixture.docx" }, {}));
    await assert.rejects(readDocxUpload({ filepath: file, originalFilename: "fixture.pdf" }, {}), { status: 400 });
    const sparse = await open(file, "w"); try { await sparse.truncate(MAX_DOCX_BYTES + 1); } finally { await sparse.close(); }
    await assert.rejects(readDocxUpload({ filepath: file, originalFilename: "fixture.docx" }, {}), { status: 400 });
    assert.deepEqual((await readdir(tmpdir())).filter(name => name.startsWith("lms-docx-")).sort(), before);
  } finally { await rm(input, { recursive: true, force: true }); }
});

test("unmatched knowledge point labels remain available for human mapping", async () => {
  const result = await importDocx(buildUnknownKnowledgePointDocx(), {});
  assert.ok(result.review.some(q => q.knowledgePointNames.length > 0));
  assert.equal(result.payload.questions[0].knowledgePointDocumentIds.length, 0);
});

test("option image references remain explicit until a reviewer links media", async () => {
  const result = await importDocx(buildOptionImageDocx(), {});
  assert.ok(result.images.length > 0);
  assert.match(JSON.stringify(result.payload), /⟦image:/);
});

test("importDocx hands the provider only order and body", async () => {
  const prompts: string[] = [];
  await importDocx(buildFormulaDocx(), { provider: "openai-compatible", baseURL: "https://provider.example.test/v1", apiKey: "test-only", model: "fixture", temperature: "0", requestTimeoutMs: "1000" },
    async request => { prompts.push(request.userPrompt); return { suggestions: [] }; });
  assert.equal(prompts.length, 1);
  for (const item of JSON.parse(prompts[0]) as Record<string, unknown>[]) assert.deepEqual(Object.keys(item).sort(), ["body", "order"]);
  assert.equal(/isCorrect|options|explanation|points/.test(prompts[0]), false);
});
