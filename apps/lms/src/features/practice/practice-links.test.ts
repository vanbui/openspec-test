import { describe, expect, it } from 'vitest';
import { practiceHref, resolvePracticeContext, subjectChoices } from './practice-links';

const id = (letter: string) => letter.repeat(24);
const level = (sl: string, subject: string, lv: string, name: string, extra: Record<string, unknown> = {}) =>
  ({ documentId: id(sl), subject: { documentId: id(subject), name: subject === 'm' ? 'Mathematics' : 'English' }, level: { documentId: id(lv), name, value: Number(name.replace(/\D/g, '')) }, ...extra });

describe('practice choices (UI16-17)', () => {
  it('groups distinct enrolled subject-levels by subject, including subjects with nothing attempted', () => {
    const choices = subjectChoices([level('a', 'm', 'x', 'Year 6'), level('b', 'm', 'y', 'Year 5'), level('a', 'm', 'x', 'Year 6'), level('c', 'e', 'z', 'Year 5')]);
    expect(choices.map(choice => choice.name)).toEqual(['English', 'Mathematics']);
    expect(choices[1]!.levels.map(choice => choice.label)).toEqual(['Year 5', 'Year 6']);
  });
  it('drops a subject-level whose ids can’t be verified, never guessing one', () => {
    expect(subjectChoices([{ displayName: 'No ids' }, { documentId: id('a'), subject: { name: 'Maths' }, level: { documentId: id('x') } }, undefined])).toEqual([]);
  });
});

describe('practice context', () => {
  const choices = subjectChoices([level('a', 'm', 'x', 'Year 5'), level('b', 'm', 'y', 'Year 6'), level('c', 'e', 'z', 'Year 5')]);
  it('refuses a subject outside the enrolment or a malformed id', () => {
    expect(resolvePracticeContext(choices, id('q'), {})).toEqual({ status: 'not-found' });
    expect(resolvePracticeContext(choices, '../m', {})).toEqual({ status: 'not-found' });
  });
  it('requires an explicit level when a subject has more than one, and ignores a foreign level', () => {
    expect(resolvePracticeContext(choices, id('m'), {}).status).toBe('choose-level');
    expect(resolvePracticeContext(choices, id('m'), { levelId: id('z') }).status).toBe('choose-level');
    expect(resolvePracticeContext(choices, id('m'), { levelId: id('y') })).toMatchObject({ status: 'ready', level: { subjectLevelId: id('b') }, review: 'due' });
  });
  it('uses the only level, carries a well-formed topic and the review choice, and drops anything else', () => {
    expect(resolvePracticeContext(choices, id('e'), { knowledgePointId: id('k'), review: 'all' })).toMatchObject({ status: 'ready', knowledgePointId: id('k'), review: 'all' });
    const loose = resolvePracticeContext(choices, id('e'), { knowledgePointId: 'Adding fractions', review: 'everything' });
    expect(loose).toMatchObject({ status: 'ready', review: 'due' });
    expect(loose).not.toHaveProperty('knowledgePointId');
    expect(resolvePracticeContext(choices, id('e'), { knowledgePointId: [id('k'), id('j')] })).not.toHaveProperty('knowledgePointId');
  });
});

describe('practiceHref', () => {
  it('builds only validated links', () => {
    expect(practiceHref({ subjectId: id('m'), levelId: id('x'), knowledgePointId: id('k'), review: 'all' })).toBe(`/practice/${id('m')}?levelId=${id('x')}&knowledgePointId=${id('k')}&review=all`);
    expect(practiceHref({ subjectId: id('m'), knowledgePointId: 'raw code' })).toBe(`/practice/${id('m')}`);
    expect(practiceHref({ subjectId: 'MA5-F1' })).toBeUndefined();
  });
});
