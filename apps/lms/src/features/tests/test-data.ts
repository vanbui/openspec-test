import type { TestDefinition } from './test-schema';
export const testId = 't'.repeat(24), attemptId = 'a'.repeat(24), scope = 'b'.repeat(64);
export const testDefinition: TestDefinition = { documentId: testId, title: 'Own test', testType: 'MODULE', deliveryMode: 'ONLINE', durationSeconds: 600, passages: [], questions: [
  { documentId: 'q'.repeat(24), body: 'Question one', answerMode: 'SINGLE', options: [{ text: 'One' }, { text: 'Two' }] },
  { documentId: 'r'.repeat(24), body: 'Question two', answerMode: 'MULTIPLE', options: [{ text: 'Three' }, { text: 'Four' }] },
] };
