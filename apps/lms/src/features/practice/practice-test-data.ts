import type { SafeMathHtml } from '@idambox/math-markdown/render-math-markdown';
import type { PracticeSet, PracticeInput } from './practice-schema';
export const subjectId = 'j'.repeat(24);
export const set: PracticeSet = { documentId: 'q'.repeat(24), name: 'Own practice', subjectLevel: { documentId: 'l'.repeat(24), displayName: 'Year 5 Mathematics', subject: { documentId: subjectId, name: 'Mathematics' } }, items: [1, 2].map(n => ({ documentId: String(n).padStart(24, 'u'), question: { documentId: String(n).padStart(24, 'v'), body: 'Find the sum.', answerMode: 'SINGLE', options: [{ text: '2' }, { text: '3' }] } })) };
export const scope = 'a'.repeat(64);
export const input: PracticeInput = { scope, subjectId, answer: { requestId: 'stable-request', questionSetId: set.documentId, itemId: set.items[0].documentId, questionId: set.items[0].question.documentId, selectedOptionIndices: [0] } };
export const acknowledgement = { documentId: 'a'.repeat(24), attemptedAt: '2026-11-12T09:00:00Z', isCorrect: true, selectedOptionIndices: [0], selectedOptionTexts: ['2'], explanation: 'One plus one makes two.' };

/** The acknowledgement after the service has rendered the explanation on the server (STU-12). */
export const settledAcknowledgement = { documentId: 'a'.repeat(24), attemptedAt: '2026-11-12T09:00:00Z', isCorrect: true, selectedOptionIndices: [0], selectedOptionTexts: ['2'], explanationHtml: '<p>One plus one makes two.</p>\n' as SafeMathHtml };
