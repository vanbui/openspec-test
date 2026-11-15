/** Server-owned grading data; this module has no transport or persistence dependencies. */
export interface GradeableOption {
  text?: string | null;
  isCorrect?: boolean;
}

/**
 * Numeric question and knowledge-point IDs belong only to the internal grading
 * adapter. They never replace or change HTTP documentId identity.
 */
export interface GradeableQuestion {
  id: number;
  options: GradeableOption[];
  points?: number | null;
  knowledgePoints?: { id: number }[] | null;
}

export interface GradedAnswer {
  questionId: number;
  selectedOptionIndices: number[];
  selectedOptionTexts: string[];
  correctOptionIndices: number[];
  correctOptionTexts: string[];
  isCorrect: boolean;
  pointsAwarded: number;
  knowledgePointIds: number[];
}

export interface GradeResult {
  answers: GradedAnswer[];
  score: number;
}

/** True when two arrays contain exactly the same set of numbers. */
export function setEquals(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  const right = new Set(b);
  return a.every((value) => right.has(value));
}

/**
 * Returns a new ascending, de-duplicated array containing only integer option
 * indices in the question's range. Invalid or non-array input means blank.
 */
export function normalizeSelectedIndices(raw: unknown, optionCount: number): number[] {
  if (!Array.isArray(raw) || !Number.isInteger(optionCount) || optionCount < 0) return [];
  return Array.from(
    new Set(raw.filter((value): value is number => Number.isInteger(value) && value >= 0 && value < optionCount)),
  ).sort((left, right) => left - right);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Grade a complete question set with all-or-nothing set equality. The function
 * never mutates either input and derives answer text/correctness exclusively
 * from the supplied question data.
 */
export function gradeAnswers(
  questions: readonly GradeableQuestion[],
  selections: ReadonlyMap<number, readonly number[]>,
): GradeResult {
  let totalPoints = 0;
  let totalAwarded = 0;

  const answers: GradedAnswer[] = questions.map((question) => {
    const points = question.points ?? 1;
    totalPoints += points;

    const correctOptionIndices = question.options
      .map((option, index) => (option.isCorrect === true ? index : -1))
      .filter((index) => index >= 0);
    const correctOptionTexts = correctOptionIndices.map((index) => question.options[index]?.text ?? '');
    const selectedOptionIndices = normalizeSelectedIndices(selections.get(question.id), question.options.length);
    const selectedOptionTexts = selectedOptionIndices.map((index) => question.options[index]?.text ?? '');
    const isCorrect = correctOptionIndices.length > 0 && setEquals(selectedOptionIndices, correctOptionIndices);
    const pointsAwarded = isCorrect ? points : 0;
    totalAwarded += pointsAwarded;

    return {
      questionId: question.id,
      selectedOptionIndices,
      selectedOptionTexts,
      correctOptionIndices: [...correctOptionIndices],
      correctOptionTexts,
      isCorrect,
      pointsAwarded,
      knowledgePointIds: (question.knowledgePoints ?? []).map((knowledgePoint) => knowledgePoint.id),
    };
  });

  return {
    answers,
    score: totalPoints === 0 ? 0 : round2((totalAwarded / totalPoints) * 100),
  };
}
