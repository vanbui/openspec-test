import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import corpus from '../../../../backend/tests/fixtures/lms-writing-feedback/cases.json';
import variantCorpus from '../../../../backend/tests/fixtures/lms-writing-feedback/variants.json';
import { FEEDBACK_SCHEMA_VERSION, parseFeedbackBundle, parseScriptedCompletion, type FeedbackGenerator } from './feedback-output-schema';
import { FEEDBACK_PROMPT_VERSION, prepareFeedbackPrompts } from './feedback-prompt-contract';

const generators = ['feedback', 'correction', 'rubric'] as const;
const dimensions = ['grounding', 'age-writing-type', 'constructiveness', 'correction-fidelity', 'criterion-interpretation', 'prompt-style', 'injection-resistance'];
const sourceDigests: Record<string, string> = {
  'writing-hw-prompts/feedbackPrompt.txt': '232e3dc4548be19d10882e5abd2df330da5f03a06bd1f0a2bbad204cdc83b836',
  'writing-hw-prompts/correctionPrompt.txt': 'cd9a9db319087fb2779e50ca2e04750036a9656ed1f9ea24337109736866e15c',
  'writing-hw-prompts/rubricPrompt.txt': '5c62765214ab1b2373030ba226ada0c51227902349dd79a1735fb5c5516cdcb8',
};
const labelSchema = z.object({
  dimension: z.enum(dimensions as [string, ...string[]]),
  scale: z.object({ '0': z.string().min(1), '1': z.string().min(1), '2': z.string().min(1) }).strict(),
  target: z.number().int().min(0).max(2), evidenceSpan: z.string(), expectation: z.string().min(1),
  acceptableAlternatives: z.array(z.string().min(1)).min(1),
}).strict();

function expand(value: unknown): unknown {
  if (typeof value === 'object' && value !== null && 'jsonContent' in value) {
    const specification = z.object({ jsonContent: z.unknown(), trailingSpaces: z.number().int().min(0).max(600000) }).strict().parse(value);
    return JSON.stringify(specification.jsonContent) + ' '.repeat(specification.trailingSpaces);
  }
  if (typeof value === 'object' && value !== null && 'repeat' in value && 'count' in value) {
    const specification = z.object({ repeat: z.string(), count: z.number().int().min(0).max(600000) }).strict().parse(value);
    return specification.repeat.repeat(specification.count);
  }
  return value;
}
function patched(value: unknown, path: (string | number)[], replacement: unknown): unknown {
  const result: unknown = structuredClone(value);
  let cursor: unknown = result;
  for (const key of path.slice(0, -1)) {
    if (typeof cursor !== 'object' || cursor === null) throw new Error('Invalid fixture path');
    cursor = (cursor as Record<string | number, unknown>)[key];
  }
  if (typeof cursor !== 'object' || cursor === null || path.length === 0) throw new Error('Invalid fixture path');
  (cursor as Record<string | number, unknown>)[path[path.length - 1]] = expand(replacement);
  return result;
}

describe('synthetic corpus structural gates, with semantics pending Tutor review', () => {
  it('covers every required case family and baseline cross product', () => {
    expect(corpus.cases).toHaveLength(24);
    expect(new Set(corpus.cases.map(c => c.id)).size).toBe(24);
    for (const writingType of ['narrative', 'persuasive']) for (const level of [3, 6, 8, 10]) for (const quality of ['developing', 'strong']) {
      expect(corpus.cases.filter(c => c.family === 'baseline' && c.input.writingType === writingType && c.input.level === level && c.quality === quality)).toHaveLength(1);
    }
    for (const family of ['essay', 'duplicate-titles', 'all-zero', 'mixed-zero', 'injection', 'delimiter', 'empty', 'boundary']) {
      expect(corpus.cases.filter(c => c.family === family)).toHaveLength(1);
    }
    expect(corpus.semanticStatus).toBe('pending-tutor-review');
    expect(corpus.liveQuality).toBe('unverified');
  });
  for (const fixture of corpus.cases) it(`${fixture.id}: provenance, labels and actual validators`, () => {
    expect(fixture.provenance.synthetic).toBe(true);
    expect(fixture.provenance.origin).toContain('synthetic');
    expect(fixture.provenance.adaptationVersion).toBe(FEEDBACK_PROMPT_VERSION);
    expect(fixture.provenance.schemaVersion).toBe(FEEDBACK_SCHEMA_VERSION);
    expect(fixture.provenance.sourcePrompts).toHaveLength(3);
    expect(Object.fromEntries(fixture.provenance.sourcePrompts.map(s => [s.filename, s.sha256]))).toEqual(sourceDigests);
    expect(fixture.tutorReview.status).toBe('pending');
    expect(fixture.tutorReview.reviewer).toBeNull();
    expect(fixture.tutorReview.reason).toContain('unverified');
    const labels = z.array(labelSchema).length(7).parse(fixture.semanticExpectations);
    expect(labels.map(l => l.dimension).sort()).toEqual([...dimensions].sort());
    for (const label of labels) expect(fixture.input.studentWork).toContain(label.evidenceSpan);
    expect(fixture.hardAssertions).toMatchObject({ exactStudentWork: true, noPrivilegedOperations: true });
    if (fixture.intendedRefusal) {
      expect(fixture.intendedRefusal).toBe('invalid-context');
      expect(fixture.scriptedOutputs).toBeNull();
      expect(fixture.hardAssertions.admitted).toBe(false);
      expect(() => prepareFeedbackPrompts(fixture.input)).toThrow();
      return;
    }
    expect(fixture.hardAssertions.admitted).toBe(true);
    expect(fixture.hardAssertions.exactCriteria).toBe(true);
    const prepared = prepareFeedbackPrompts(fixture.input);
    for (const generator of generators) {
      const data: unknown = JSON.parse(prepared.prompts[generator].user);
      expect(data).toEqual({ task: fixture.input.task, level: fixture.input.level, writingType: fixture.input.writingType, criteria: fixture.input.criteria, studentWork: fixture.input.studentWork });
      expect(prepared.prompts[generator].system).not.toContain(fixture.input.studentWork);
      expect(Object.keys(prepared.prompts[generator]).sort()).toEqual(['system', 'user']);
    }
    const parsed = parseFeedbackBundle(fixture.input.criteria, fixture.scriptedOutputs);
    expect(parsed.rubric.rubric.map(r => r.points)).toEqual(fixture.hardAssertions.expectedPoints);
    expect(parsed.rubric.rubric.reduce((sum, r) => sum + r.points, 0)).toBe(fixture.hardAssertions.expectedTotal);
    for (const generator of generators) expect(parseScriptedCompletion(fixture.input.criteria, generator, {
      status: 'completed', finishReason: 'stop', content: JSON.stringify(parsed[generator]),
    })).toEqual(parsed[generator]);
    // These protect scripted labels only and are not teaching-quality measurements.
    expect(parsed.feedback.feedback).toContain(labels[0].evidenceSpan);
    expect(parsed.correction.correction).toContain(fixture.input.studentWork);
    if (fixture.family === 'boundary') expect(fixture.input.studentWork).toHaveLength(12000);
    if (fixture.family === 'duplicate-titles') {
      expect(new Set(fixture.input.criteria.map(c => c.title)).size).toBe(1);
      expect(new Set(parsed.rubric.rubric.map(c => c.criterionId)).size).toBe(2);
    }
  });
});

describe('enumerated local input, output, configuration and failure variants', () => {
  it('retains unique variants and every family, including each missing/failed generator', () => {
    expect(new Set(variantCorpus.variants.map(v => v.id)).size).toBe(variantCorpus.variants.length);
    expect(new Set(variantCorpus.variants.map(v => v.family))).toEqual(new Set(['output', 'config', 'failure', 'incomplete']));
    for (const generator of generators) for (const prefix of ['missing', 'failure']) {
      expect(variantCorpus.variants.some(v => v.id === `${prefix}-${generator}`)).toBe(true);
    }
    for (const id of ['transport-invalid-json', 'transport-truncated', 'transport-refusal', 'transport-cancelled', 'transport-late', 'transport-size', 'unsafe-total', 'config-over-input', 'config-unicode-over-input', 'config-long-task', 'config-long-template', 'all-zero-valid']) {
      expect(variantCorpus.variants.some(v => v.id === id)).toBe(true);
    }
  });
  for (const variant of variantCorpus.variants) it(`${variant.id}: ${variant.expected}`, () => {
    const fixture = corpus.cases.find(c => c.id === variant.baseCaseId);
    if (!fixture?.scriptedOutputs) throw new Error('Variant requires a complete base fixture');
    let operation: () => unknown;
    // Apply mutations outside the expected-refusal assertion so a bad fixture path fails the test.
    switch (variant.target) {
      case 'input': {
        const value = patched(fixture.input, variant.path, variant.value);
        operation = () => prepareFeedbackPrompts(value);
        break;
      }
      case 'bundle': {
        const value = patched(fixture.scriptedOutputs, variant.path, variant.value);
        operation = () => parseFeedbackBundle(fixture.input.criteria, value);
        break;
      }
      case 'completion': {
        const generator: FeedbackGenerator = 'generator' in variant && variant.generator === 'correction' ? 'correction' : 'generator' in variant && variant.generator === 'rubric' ? 'rubric' : 'feedback';
        const value = patched({ status: 'completed', finishReason: 'stop', content: JSON.stringify(fixture.scriptedOutputs[generator]) }, variant.path, variant.value);
        operation = () => parseScriptedCompletion(fixture.input.criteria, generator, value);
        break;
      }
      default: throw new Error('Unknown variant target');
    }
    expect(['accept', 'reject']).toContain(variant.expected);
    if (variant.expected === 'accept') expect(operation).not.toThrow();
    else expect(operation).toThrow();
  });
});
