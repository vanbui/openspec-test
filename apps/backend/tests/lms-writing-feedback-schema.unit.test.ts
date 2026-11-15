import assert from "node:assert/strict";
import test from "node:test";

import {
  FEEDBACK_LIMITS, createFeedbackOutputSchemas, feedbackCriteriaSchema, feedbackLimits, feedbackTransportSchemas, parseFeedbackBundle, parseScriptedCompletion,
} from "../src/lms/writing/feedback-schemas";

const A = "a".repeat(24);
const B = "b".repeat(24);
const criteria = [
  { documentId: A, title: "Ideas", tiers: [{ points: 0, descriptor: "None" }, { points: 2, descriptor: "Some" }, { points: 4, descriptor: "Developed" }] },
  { documentId: B, title: "Ideas", tiers: [{ points: 0, descriptor: "None" }, { points: 3, descriptor: "Clear" }] },
];
const bundle = () => ({
  feedback: { feedback: "A clear opening." },
  correction: { correction: "The kite fell." },
  rubric: { rubric: [{ criterionId: A, points: 2 }, { criterionId: B, points: 3 }] },
});
const refuses = (fn: () => unknown) => assert.throws(fn);

test("a complete strict bundle parses, including duplicate titles and exact zero", () => {
  assert.deepEqual(parseFeedbackBundle(criteria, bundle()), bundle());
  const zero = { ...bundle(), rubric: { rubric: [{ criterionId: A, points: 0 }, { criterionId: B, points: 0 }] } };
  assert.deepEqual(parseFeedbackBundle(criteria, zero).rubric.rubric.map(r => r.points), [0, 0]);
});

test("partial, extra or blank outputs refuse the whole bundle", () => {
  const { rubric: _omitted, ...partial } = bundle();
  refuses(() => parseFeedbackBundle(criteria, partial));
  refuses(() => parseFeedbackBundle(criteria, { ...bundle(), finalScore: 5 }));
  refuses(() => parseFeedbackBundle(criteria, { ...bundle(), feedback: { feedback: "ok", rationale: "x" } }));
  refuses(() => parseFeedbackBundle(criteria, { ...bundle(), feedback: { feedback: " \n\t" } }));
  refuses(() => parseFeedbackBundle(criteria, { ...bundle(), correction: { correction: "x".repeat(FEEDBACK_LIMITS.maxCorrectionChars + 1) } }));
  refuses(() => parseFeedbackBundle(criteria, { ...bundle(), feedback: { feedback: "x".repeat(FEEDBACK_LIMITS.maxFeedbackChars + 1) } }));
});

test("rubric rows must name every criterion once with an exact supplied tier", () => {
  const rows = (value: unknown) => ({ ...bundle(), rubric: { rubric: value } });
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: 2 }])));
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: 2 }, { criterionId: A, points: 2 }])));
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: 2 }, { criterionId: "c".repeat(24), points: 3 }])));
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: 1 }, { criterionId: B, points: 3 }])));
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: 2.5 }, { criterionId: B, points: 3 }])));
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: -2 }, { criterionId: B, points: 3 }])));
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: "2" }, { criterionId: B, points: 3 }])));
  refuses(() => parseFeedbackBundle(criteria, rows([{ criterionId: A, points: 2, title: "Ideas" }, { criterionId: B, points: 3 }])));
});

test("criteria need unique IDs, unambiguous tiers and a safe possible total", () => {
  const schema = feedbackCriteriaSchema();
  assert.equal(schema.safeParse(criteria).success, true);
  assert.equal(schema.safeParse([criteria[0], { ...criteria[1], documentId: A }]).success, false);
  assert.equal(schema.safeParse([{ ...criteria[0], tiers: [{ points: 1, descriptor: "x" }, { points: 1, descriptor: "y" }] }]).success, false);
  assert.equal(schema.safeParse([{ ...criteria[0], tiers: [] }]).success, false);
  assert.equal(schema.safeParse([{ ...criteria[0], title: "  " }]).success, false);
  assert.equal(schema.safeParse([]).success, false);
  const huge = (id: string) => ({ documentId: id, title: "T", tiers: [{ points: Number.MAX_SAFE_INTEGER, descriptor: "max" }] });
  assert.equal(schema.safeParse([huge(A), huge(B)]).success, false);
});

test("limits may be lowered but never raised above the version-one ceilings", () => {
  const lowered = feedbackLimits({ ...FEEDBACK_LIMITS, maxFeedbackChars: 10 });
  assert.equal(Object.isFrozen(lowered), true);
  refuses(() => parseFeedbackBundle(criteria, { ...bundle(), feedback: { feedback: "x".repeat(11) } }, lowered));
  refuses(() => feedbackLimits({ ...FEEDBACK_LIMITS, maxFeedbackChars: FEEDBACK_LIMITS.maxFeedbackChars + 1 }));
  refuses(() => feedbackLimits({ ...FEEDBACK_LIMITS, maxCriteria: 0 }));
  refuses(() => feedbackLimits({ ...FEEDBACK_LIMITS, extra: 1 }));
});

test("transport schemas are strict and keep the same bounds as the zod contract", () => {
  const transport = feedbackTransportSchemas() as unknown as Record<string, {
    additionalProperties?: unknown; required?: string[]; properties: Record<string, {
      maxLength?: number; minLength?: number; minItems?: number; maxItems?: number;
      items?: { additionalProperties?: unknown; required?: string[]; properties: Record<string, { pattern?: string; type?: string; minimum?: number }> };
    }>;
  }>;
  for (const [key, schema] of Object.entries(transport)) {
    assert.equal(schema.additionalProperties, false, key);
    assert.deepEqual(schema.required, [key]);
  }
  assert.equal(transport.feedback.properties.feedback.maxLength, FEEDBACK_LIMITS.maxFeedbackChars);
  assert.equal(transport.feedback.properties.feedback.minLength, 1);
  assert.equal(transport.correction.properties.correction.maxLength, FEEDBACK_LIMITS.maxCorrectionChars);
  const rubric = transport.rubric.properties.rubric;
  assert.equal(rubric.minItems, 1);
  assert.equal(rubric.maxItems, FEEDBACK_LIMITS.maxCriteria);
  assert.equal(rubric.items?.additionalProperties, false);
  assert.deepEqual([...(rubric.items?.required ?? [])].sort(), ["criterionId", "points"]);
  assert.equal(rubric.items?.properties.criterionId.pattern, "^[a-z0-9]{24}$");
  assert.equal(rubric.items?.properties.points.type, "integer");
  assert.equal(rubric.items?.properties.points.minimum, 0);
  // A lowered limit changes the derived transport bound in step.
  const lowered = feedbackTransportSchemas({ ...FEEDBACK_LIMITS, maxCriteria: 7 }) as unknown as typeof transport;
  assert.equal(lowered.rubric.properties.rubric.maxItems, 7);
});

test("transport-valid values still need dynamic membership and non-blank validation", () => {
  // Shapes a transport schema accepts but the bound criteria refuse.
  const schemas = createFeedbackOutputSchemas(criteria);
  assert.equal(schemas.rubric.safeParse({ rubric: [{ criterionId: "c".repeat(24), points: 9 }] }).success, false);
  assert.equal(schemas.feedback.safeParse({ feedback: "   " }).success, false);
});

test("scripted completions enforce status, byte budget and JSON before output parsing", () => {
  const content = JSON.stringify(bundle().feedback);
  assert.deepEqual(parseScriptedCompletion(criteria, "feedback", { status: "completed", finishReason: "stop", content }), bundle().feedback);
  refuses(() => parseScriptedCompletion(criteria, "feedback", { status: "completed", finishReason: "length", content }));
  refuses(() => parseScriptedCompletion(criteria, "feedback", { status: "failed", finishReason: "stop", content }));
  refuses(() => parseScriptedCompletion(criteria, "feedback", { status: "completed", finishReason: "stop", content: "{" }));
  refuses(() => parseScriptedCompletion(criteria, "feedback", { status: "completed", finishReason: "stop", content: content + " ".repeat(FEEDBACK_LIMITS.maxResponseBytes) }));
  // Multi-byte text counts in UTF-8 bytes, not UTF-16 units.
  const limits = { ...FEEDBACK_LIMITS, maxResponseBytes: 100 };
  const wide = JSON.stringify({ feedback: "é".repeat(60) });
  assert.ok(wide.length <= 100 && Buffer.byteLength(wide, "utf8") > 100);
  assert.deepEqual(parseScriptedCompletion(criteria, "feedback", { status: "completed", finishReason: "stop", content: wide }), { feedback: "é".repeat(60) });
  refuses(() => parseScriptedCompletion(criteria, "feedback", { status: "completed", finishReason: "stop", content: wide }, limits));
});
