import type { TestDefinition } from './test-schema';
export const testId = 't'.repeat(24), attemptId = 'a'.repeat(24), scope = 'b'.repeat(64);
export const testDefinition: TestDefinition = { documentId: testId, title: 'Own test', testType: 'MODULE', deliveryMode: 'ONLINE', durationSeconds: 600, passages: [], questions: [
  { documentId: 'q'.repeat(24), body: 'Question one', answerMode: 'SINGLE', options: [{ text: 'One' }, { text: 'Two' }] },
  { documentId: 'r'.repeat(24), body: 'Question two', answerMode: 'MULTIPLE', options: [{ text: 'Three' }, { text: 'Four' }] },
] };
/** The own result's self-contained definition and subject-level (approved item 5). */
export const resultDefinition = { ...testDefinition, title: 'Own test' };
export const resultSubjectLevel = { documentId: 'l'.repeat(24), displayName: 'Maths Year 7', subject: { documentId: 'j'.repeat(24), name: 'Maths' }, level: { documentId: 'v'.repeat(24), name: 'Year 7' } };
