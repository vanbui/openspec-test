import { z } from 'zod';
import { startInputSchema, resultResponseSchema, type ResultDefinition } from './test-schema';
import { validSnapshot } from './answer-snapshot';
import { setSchema } from '@/features/practice/practice-schema';
import { practiceHref } from '@/features/practice/practice-links';
import { documentIdSchema } from '@/features/classes/classes-schema';
export const resultInputSchema = startInputSchema.required({ attemptId: true });
export type ResultInput = z.infer<typeof resultInputSchema>;
export type SubmittedResult = z.infer<typeof resultResponseSchema>['data'];
export const materializeBodySchema = z.strictObject({ data: z.strictObject({ attemptId: resultInputSchema.shape.attemptId }) });
export const materializeResponseSchema = z.strictObject({ data: setSchema });
/** The own result is self-contained (approved item 5): its definition comes from the result, never the player. */
export type TestResult = { definition: ResultDefinition; result: SubmittedResult };
export function testResult(result: SubmittedResult): TestResult { return { definition: result.definition, result }; }
type Graded = Pick<SubmittedResult, 'answers' | 'analysis'>;
/** Join only server rows that belong to this admitted definition; grading remains server supplied. */
export function validResult(definition: ResultDefinition, result: Graded): boolean {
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

/** Stored per-question outcome (UI16-13). Unknown grading is never shown as Wrong. */
export type AnswerOutcome = 'right' | 'wrong' | 'unanswered' | 'unknown';
const isPoints = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
export function resultRows({ definition, result }: TestResult) {
  return definition.questions.map(question => {
    const answer = result.answers?.find(a => a.question.documentId === question.documentId);
    const analysis = result.analysis?.find(a => a.questionId === question.documentId);
    const selected = analysis?.selectedOptionIndices ?? answer?.selectedOptionIndices;
    const isCorrect = analysis?.isCorrect ?? answer?.isCorrect;
    const awarded = analysis?.pointsAwarded ?? answer?.pointsAwarded;
    // Unanswered only from stored empty-answer evidence; correctness from the stored grade alone.
    const outcome: AnswerOutcome = isCorrect === true ? 'right' : selected !== undefined && selected.length === 0 ? 'unanswered' : isCorrect === false ? 'wrong' : 'unknown';
    const possible = isPoints(question.points) ? question.points : undefined;
    return { question, selected, correct: analysis?.correctOptionIndices ?? answer?.correctOptionIndices, isCorrect, outcome,
      points: isPoints(awarded) && (possible === undefined || awarded <= possible) ? awarded : undefined, possible,
      explanation: analysis?.explanation?.trim() ? analysis.explanation : undefined, knowledgePoints: analysis?.knowledgePoints };
  });
}
export type ResultRow = ReturnType<typeof resultRows>[number];

/** Up to two decimal places, without trailing zeros; fractional test points are kept (not the integer writing helper). */
export function formatPoints(value: number): string {
  return String(Math.round(value * 100) / 100);
}
/**
 * The marks ratio from complete stored points (UI16-11): earned is the sum of every question's stored pointsAwarded and
 * the maximum the sum of every question's authored points. A missing value, or a zero or unknown maximum, gives no ratio.
 * The percentage is the stored score, available on its own; it is never derived from points, nor points from it.
 */
export function resultScore(data: TestResult): { earned?: number; maximum?: number; percentage?: number } {
  const rows = resultRows(data);
  const possible = rows.map(row => row.possible);
  const maximum = possible.every(isPoints) ? possible.reduce((sum, value) => sum + value, 0) : undefined;
  const awarded = rows.map(row => row.points);
  const earned = awarded.every(isPoints) ? awarded.reduce((sum, value) => sum + value, 0) : undefined;
  const ratio = earned !== undefined && maximum !== undefined && maximum > 0 && earned <= maximum + 1e-9;
  const stored = data.result.score;
  const percentage = typeof stored === 'number' && Number.isFinite(stored) && stored >= 0 && stored <= 100 ? stored : undefined;
  return { ...(ratio ? { earned, maximum } : {}), ...(percentage === undefined ? {} : { percentage }) };
}
/** C17 and C18: each value is unavailable on its own; neither stands in for the other. */
export function scoreText(score: ReturnType<typeof resultScore>): { marks: string; percentage: string } {
  return {
    marks: score.earned !== undefined && score.maximum !== undefined ? `${formatPoints(score.earned)} out of ${formatPoints(score.maximum)}` : 'Marks unavailable',
    percentage: score.percentage !== undefined ? `${formatPoints(score.percentage)}%` : 'Score unavailable',
  };
}
export function questionPointsText(row: Pick<ResultRow, 'points' | 'possible'>): string {
  if (row.points === undefined) return 'Points unavailable';
  return row.possible === undefined ? `${formatPoints(row.points)} ${row.points === 1 ? 'point' : 'points'}` : `${formatPoints(row.points)} out of ${formatPoints(row.possible)} ${row.possible === 1 ? 'point' : 'points'}`;
}

export type ResultTopic = { id: string; title: string; href: string };
/**
 * UI16-20: distinct named topics from stored wrong or unanswered answers (isCorrect === false), linked with the result's
 * own verified subject-level. A topic without an id or a name, or a result without a verified subject, is unavailable
 * evidence (C23), never a guessed topic or a raw code.
 */
export function resultTopics(data: TestResult): { topics: ResultTopic[]; unavailable: boolean; subjectHref?: string } {
  const level = data.result.subjectLevel;
  const subjectId = documentIdSchema.safeParse(level.subject?.documentId).success ? level.subject.documentId : undefined;
  const levelId = level.level && documentIdSchema.safeParse(level.level.documentId).success ? level.level.documentId : undefined;
  const subjectHref = subjectId ? practiceHref({ subjectId, levelId }) : undefined;
  const topics = new Map<string, ResultTopic>();
  let unavailable = false;
  for (const row of resultRows(data)) {
    if (row.isCorrect !== false) continue;
    for (const point of row.knowledgePoints ?? []) {
      const title = point.title?.trim();
      const id = point.documentId;
      const href = subjectId && title && id && documentIdSchema.safeParse(id).success ? practiceHref({ subjectId, levelId, knowledgePointId: id }) : undefined;
      if (!href || !title || !id) { unavailable = true; continue; }
      if (!topics.has(id)) topics.set(id, { id, title, href });
    }
  }
  return { topics: [...topics.values()].sort((a, b) => a.title.localeCompare(b.title) || (a.id < b.id ? -1 : 1)), unavailable, ...(subjectHref ? { subjectHref } : {}) };
}
/** The verified subject and level line for the summary; absent names are omitted, never replaced by ids. */
export function subjectLevelText(data: TestResult): string | undefined {
  const level = data.result.subjectLevel;
  const subject = level.subject?.name?.trim(), name = level.level?.name?.trim();
  return subject ? name ? `${subject} · ${name}` : subject : level.displayName?.trim() || undefined;
}
