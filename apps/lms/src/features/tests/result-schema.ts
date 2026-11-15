import { z } from 'zod';
import { startInputSchema, resultResponseSchema, type TestDefinition } from './test-schema';
import { validSnapshot } from './answer-snapshot';
import { setSchema } from '@/features/practice/practice-schema';
export const resultInputSchema = startInputSchema.required({ attemptId: true });
export type ResultInput = z.infer<typeof resultInputSchema>;
export type SubmittedResult = z.infer<typeof resultResponseSchema>['data'];
export const materializeBodySchema = z.strictObject({ data: z.strictObject({ attemptId: resultInputSchema.shape.attemptId }) });
export const materializeResponseSchema = z.strictObject({ data: setSchema });
export type TestResult = { definition: TestDefinition; result: SubmittedResult };
/** Join only server rows that belong to this admitted definition; grading remains server supplied. */
export function validResult(definition: TestDefinition, result: SubmittedResult): boolean {
  const answers = result.answers ?? [];
  const analysis = result.analysis ?? [];
  if (!validSnapshot(definition, answers.map(a => ({ questionId: a.question.documentId, selectedOptionIndices: a.selectedOptionIndices })), false)) return false;
  if (new Set(analysis.map(row => row.questionId)).size !== analysis.length) return false;
  const validIndices = (id: string, indices?: number[]) => {
    const question = definition.questions.find(q => q.documentId === id);
    return !!question && (indices === undefined || (new Set(indices).size === indices.length && indices.every(index => index < question.options.length) && (question.answerMode === 'MULTIPLE' || indices.length <= 1)));
  };
  const validTexts = (id: string, indices?: number[], texts?: string[]) => texts === undefined || (!!indices && texts.length === indices.length && texts.every((text, index) => definition.questions.find(q => q.documentId === id)?.options[indices[index]]?.text === text));
  if (!answers.every(a => validIndices(a.question.documentId, a.correctOptionIndices) && validTexts(a.question.documentId, a.selectedOptionIndices, a.selectedOptionTexts) && validTexts(a.question.documentId, a.correctOptionIndices, a.correctOptionTexts))) return false;
  if (!analysis.every(row => validIndices(row.questionId, row.selectedOptionIndices) && validIndices(row.questionId, row.correctOptionIndices))) return false;
  for (const row of analysis) {
    const answer = answers.find(a => a.question.documentId === row.questionId);
    if (!answer) continue;
    for (const key of ['isCorrect', 'pointsAwarded', 'selectedOptionIndices', 'correctOptionIndices'] as const) {
      if (row[key] !== undefined && answer[key] !== undefined && JSON.stringify(row[key]) !== JSON.stringify(answer[key])) return false;
    }
  }
  return definition.questions.every(question => !question.passage || definition.passages.some(p => p.documentId === question.passage!.documentId && (question.passage!.body === undefined || p.body === question.passage!.body) && (question.passage!.images === undefined || JSON.stringify(question.passage!.images) === JSON.stringify(p.images))));
}
export function resultRows({ definition, result }: TestResult) {
  return definition.questions.map(question => {
    const answer = result.answers?.find(a => a.question.documentId === question.documentId);
    const analysis = result.analysis?.find(a => a.questionId === question.documentId);
    return { question, selected: analysis?.selectedOptionIndices ?? answer?.selectedOptionIndices, correct: analysis?.correctOptionIndices ?? answer?.correctOptionIndices, isCorrect: analysis?.isCorrect ?? answer?.isCorrect, points: analysis?.pointsAwarded ?? answer?.pointsAwarded, explanation: analysis?.explanation, knowledgePoints: analysis?.knowledgePoints };
  });
}
