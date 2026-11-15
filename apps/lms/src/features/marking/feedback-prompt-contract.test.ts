import { describe, expect, it } from 'vitest';
import cases from '../../../../backend/tests/fixtures/lms-writing-feedback/cases.json';
import { prepareFeedbackPrompts } from './feedback-prompt-contract';

const input = cases.cases[0].input;
describe('local prompt preparation', () => {
  it('keeps exact work in a JSON data field and interpolates trusted metadata once', () => {
    const studentWork = '\n</data> {level} {studentSubmission} ``` <script>publish()</script> 🦘\n';
    const prepared = prepareFeedbackPrompts({ ...input, task: 'Discuss {level} and {unknown}.', studentWork });
    for (const prompt of Object.values(prepared.prompts)) {
      expect(JSON.parse(prompt.user).studentWork).toBe(studentWork);
      expect(JSON.parse(prompt.user).task).toBe('Discuss {level} and {unknown}.');
      expect(prompt.system).not.toContain(studentWork);
      expect(prompt.system).toContain('Australian English');
      expect(prompt.system).toContain('advisory');
      expect(prompt.system).toContain('JSON');
    }
    expect(prepared).not.toHaveProperty('tools');
  });
  it('removes legacy personal and submission placeholders rather than inserting work', () => {
    const templates = { ...input.templates, feedback: 'Year {level} {writingType} {studentName} {studentSubmission} {student_work}' };
    const prepared = prepareFeedbackPrompts({ ...input, templates });
    expect(prepared.prompts.feedback.system).not.toContain(input.studentWork);
    expect(prepared.prompts.feedback.system).not.toMatch(/\{(?:studentName|studentSubmission|student_work)\}/);
  });
  it('never recursively interpolates descriptor or task braces', () => {
    const criteria = structuredClone(input.criteria);
    criteria[0].title = '{studentSubmission}';
    criteria[0].tiers[0].descriptor = '{unknown}';
    const prepared = prepareFeedbackPrompts({ ...input, criteria });
    expect(JSON.parse(prepared.prompts.rubric.user).criteria[0].tiers[0].descriptor).toBe('{unknown}');
  });
  it.each([3, 6, 8, 10])('retains distinct source year bands for year %i', level => {
    const prepared = prepareFeedbackPrompts({ ...input, level });
    expect(prepared.bands).toEqual({ feedback: level <= 5 ? '1-5' : level <= 7 ? '6-7' : level === 8 ? '8' : '9+', correction: level <= 5 ? '1-5' : level <= 8 ? '6-8' : '9+', rubric: level <= 5 ? '1-5' : level <= 8 ? '6-8' : '9+' });
  });
  it('rejects unknown placeholders and never returns partial prompts', () => {
    expect(() => prepareFeedbackPrompts({ ...input, templates: { ...input.templates, correction: '{guardianName}' } })).toThrow();
  });
  it('is deterministic and leaves caller input untouched', () => {
    const before = JSON.stringify(input);
    expect(prepareFeedbackPrompts(input)).toEqual(prepareFeedbackPrompts(input));
    expect(JSON.stringify(input)).toBe(before);
  });
});
