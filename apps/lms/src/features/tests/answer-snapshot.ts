import { z } from 'zod';
import { documentIdSchema, type TestDefinition } from './test-schema';
export const snapshotSchema = z.array(z.strictObject({ questionId: documentIdSchema, selectedOptionIndices: z.array(z.number().int().min(0).max(99)).max(100).refine(indices => new Set(indices).size === indices.length) })).max(1000);
export type AnswerSnapshot = z.infer<typeof snapshotSchema>;
export function validSnapshot(definition: Pick<TestDefinition, 'questions'>, snapshot: AnswerSnapshot, complete = true): boolean {
  return snapshotSchema.safeParse(snapshot).success && (!complete || snapshot.length === definition.questions.length)
    && new Set(snapshot.map(answer => answer.questionId)).size === snapshot.length
    && snapshot.every(answer => {
      const question = definition.questions.find(question => question.documentId === answer.questionId);
      return !!question && (question.answerMode === 'MULTIPLE' || answer.selectedOptionIndices.length <= 1)
        && answer.selectedOptionIndices.every(index => index >= 0 && index < question.options.length);
    });
}
export function completeSnapshot(definition: TestDefinition, answers: AnswerSnapshot): AnswerSnapshot {
  return definition.questions.map(question => ({ questionId: question.documentId, selectedOptionIndices: [...(answers.find(answer => answer.questionId === question.documentId)?.selectedOptionIndices ?? [])].sort((a, b) => a - b) }));
}
export function sameSnapshot(left: AnswerSnapshot, right: AnswerSnapshot): boolean {
  const canonical = (snapshot: AnswerSnapshot) => JSON.stringify(snapshot.map(answer => ({ ...answer, selectedOptionIndices: [...answer.selectedOptionIndices].sort((a, b) => a - b) })).sort((a, b) => a.questionId.localeCompare(b.questionId)));
  return canonical(left) === canonical(right);
}
export function selectOption(snapshot: AnswerSnapshot, questionId: string, index: number, multiple: boolean): AnswerSnapshot {
  return snapshot.map(answer => answer.questionId !== questionId ? answer : { ...answer, selectedOptionIndices: multiple ? answer.selectedOptionIndices.includes(index) ? answer.selectedOptionIndices.filter(value => value !== index) : [...answer.selectedOptionIndices, index].sort((a, b) => a - b) : [index] });
}
