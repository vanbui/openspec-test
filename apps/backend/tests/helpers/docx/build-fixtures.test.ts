import { describe, it } from "node:test";
import { expect } from "./expect";
import { buildDraftValidity, parseDocxTest, type DocxParseResult, type DraftQuestion } from '../../../src/lms/docx/index';
import { buildAsciiCheckboxDocx, buildBoldMarkedDocx, buildConflictingMarkingDocx, buildEmptyOptionsDocx, buildFormulaDocx, buildInlineImageDocx, buildMissingHeaderDocx, buildMultiParagraphOptionDocx, buildNoCorrectAnswerDocx, buildOrphanQuestionDocx, buildPassageWithoutQuestionsDocx, buildRepeatedImageDocx, buildTableOptionsDocx, buildUnknownKnowledgePointDocx, buildWingdingsCheckboxDocx, } from '../../../src/lms/docx/fixtures/build-fixtures';
function warningCodes(result: DocxParseResult): string[] {
    return result.draft.warnings.map((warning) => warning.code);
}
function onlyQuestion(result: DocxParseResult): DraftQuestion {
    const all = [...result.draft.passages.flatMap((passage) => passage.questions), ...result.draft.questions];
    expect(all).toHaveLength(1);
    return all[0];
}
describe('build-fixtures — answer-marking tolerance layers', () => {
    it('buildWingdingsCheckboxDocx: the wingdings layer picks the checked option', () => {
        const result = parseDocxTest(buildWingdingsCheckboxDocx());
        const question = onlyQuestion(result);
        expect(question.answerMarking).toBe('wingdings');
        expect(question.options).toEqual([
            { text: 'Square', isCorrect: true },
            { text: 'Circle', isCorrect: false },
        ]);
        expect(question.answerMarkingCandidates).toEqual([
            { kind: 'wingdings', completeness: 'complete', correctOptionIndexes: [0] },
        ]);
        expect(question.missingCorrectAnswer).toBe(false);
        expect(buildDraftValidity(result.draft).canSave).toBe(true);
    });
    it('buildBoldMarkedDocx: the positional bold fallback picks the whole-line-bold option', () => {
        const result = parseDocxTest(buildBoldMarkedDocx());
        const question = onlyQuestion(result);
        expect(question.answerMarking).toBe('bold');
        expect(question.options).toEqual([
            { text: 'Paris', isCorrect: true },
            { text: 'Berlin', isCorrect: false },
            { text: 'Madrid', isCorrect: false },
        ]);
        expect(warningCodes(result)).toContain('options-inferred-by-position');
        expect(question.missingCorrectAnswer).toBe(false);
    });
    it('buildAsciiCheckboxDocx: the ascii layer picks the [x]-marked option', () => {
        const result = parseDocxTest(buildAsciiCheckboxDocx());
        const question = onlyQuestion(result);
        expect(question.answerMarking).toBe('ascii');
        expect(question.options).toEqual([
            { text: '4', isCorrect: true },
            { text: '5', isCorrect: false },
        ]);
        expect(question.missingCorrectAnswer).toBe(false);
    });
    it('buildNoCorrectAnswerDocx: every option unchecked yields missingCorrectAnswer', () => {
        const result = parseDocxTest(buildNoCorrectAnswerDocx());
        const question = onlyQuestion(result);
        expect(question.answerMarking).toBe('unicode-checkbox');
        expect(question.options.every((option) => option.isCorrect === false)).toBe(true);
        expect(question.missingCorrectAnswer).toBe(true);
        expect(warningCodes(result)).toContain('question-without-correct-answer');
        expect(buildDraftValidity(result.draft).blocking.map((issue) => issue.code)).toContain('question-without-correct-answer');
    });
});
describe('build-fixtures — malformed / edge-case structure', () => {
    it('buildPassageWithoutQuestionsDocx: the passage is kept with a warning, not dropped', () => {
        const result = parseDocxTest(buildPassageWithoutQuestionsDocx());
        expect(result.draft.passages).toHaveLength(1);
        expect(result.draft.passages[0].questions).toEqual([]);
        expect(result.draft.questions).toHaveLength(1);
        expect(warningCodes(result)).toContain('passage-without-questions');
        expect(warningCodes(result)).not.toContain('no-questions');
    });
    it('buildUnknownKnowledgePointDocx: the KP name is recorded verbatim as unmatched', () => {
        const result = parseDocxTest(buildUnknownKnowledgePointDocx());
        const question = onlyQuestion(result);
        expect(question.knowledgePoints).toEqual([
            { name: 'Nonexistent Thermodynamics Concept', kpMatch: 'unmatched', documentId: null },
        ]);
        expect(result.draft.report.knowledgePoints).toEqual({ total: 1, exact: 0, fuzzy: 0, unmatched: 1 });
    });
    it('buildMissingHeaderDocx: missing title/duration warn and default to empty/zero', () => {
        const result = parseDocxTest(buildMissingHeaderDocx());
        expect(result.draft.title).toBe('');
        expect(result.draft.durationSeconds).toBe(0);
        expect(warningCodes(result)).toContain('missing-title');
        expect(warningCodes(result)).toContain('missing-duration');
        const blockingCodes = buildDraftValidity(result.draft).blocking.map((issue) => issue.code);
        expect(blockingCodes).toContain('missing-title');
        expect(blockingCodes).toContain('missing-duration');
    });
    it('buildOrphanQuestionDocx: a 【PQUESTION】 with no open passage becomes a standalone question', () => {
        const result = parseDocxTest(buildOrphanQuestionDocx());
        expect(result.draft.passages).toEqual([]);
        expect(result.draft.questions).toHaveLength(1);
        expect(result.draft.questions[0].order).toBe(1);
        expect(warningCodes(result)).toContain('orphan-question-block');
    });
    it('buildEmptyOptionsDocx: an option with nothing after its marker is kept, not dropped', () => {
        const result = parseDocxTest(buildEmptyOptionsDocx());
        const question = onlyQuestion(result);
        expect(question.options).toEqual([
            { text: '', isCorrect: true },
            { text: 'Something', isCorrect: false },
        ]);
        expect(warningCodes(result)).toContain('empty-option-text');
        expect(buildDraftValidity(result.draft).blocking.map((issue) => issue.code)).toContain('empty-option-text');
    });
    it('buildTableOptionsDocx: options laid out as table rows parse like plain paragraphs', () => {
        const result = parseDocxTest(buildTableOptionsDocx());
        const question = onlyQuestion(result);
        expect(question.options).toEqual([
            { text: 'Correct in a table', isCorrect: true },
            { text: 'Wrong in a table', isCorrect: false },
        ]);
        expect(buildDraftValidity(result.draft).canSave).toBe(true);
    });
    it('buildMultiParagraphOptionDocx: a markerless paragraph continues the previous option', () => {
        const result = parseDocxTest(buildMultiParagraphOptionDocx());
        const question = onlyQuestion(result);
        expect(question.options).toEqual([
            { text: '7\n(a positive number divisible only by itself and one)', isCorrect: true },
            { text: '8', isCorrect: false },
        ]);
    });
});
describe('build-fixtures — formulas and images', () => {
    it('buildFormulaDocx: an inline and a display formula both land in the registry unresolved', () => {
        const result = parseDocxTest(buildFormulaDocx());
        const question = onlyQuestion(result);
        expect(result.draft.formulas).toHaveLength(2);
        expect(result.draft.formulas.map((formula) => formula.display)).toEqual([false, true]);
        for (const formula of result.draft.formulas) {
            expect(formula.formulaSource).toBeNull();
            expect(formula.latex).toBe('');
            expect(formula.ommlXml).toContain('xmlns:m=');
        }
        expect(question.body).toContain('⟦formula:f1⟧');
        expect(question.body).toContain('⟦formula:f2⟧');
        expect(result.draft.report.formulas).toEqual({ total: 2, omml: 0, vision: 0, unresolved: 2 });
    });
    it('buildInlineImageDocx: one embedded image resolves into one asset', () => {
        const result = parseDocxTest(buildInlineImageDocx());
        const question = onlyQuestion(result);
        expect(result.draft.images).toHaveLength(1);
        expect(result.draft.images[0].partName).toBe('word/media/image1.png');
        expect(result.draft.images[0].contentType).toBe('image/png');
        expect(question.imageRefs).toEqual(['i1']);
        expect(result.assets.size).toBe(1);
        expect(result.assets.get('i1')!.data.equals(Buffer.from('89504e470d0a1a0a', 'hex'))).toBe(true);
    });
    it('buildRepeatedImageDocx: the same relationship referenced twice yields two occurrences sharing bytes', () => {
        const result = parseDocxTest(buildRepeatedImageDocx());
        const question = onlyQuestion(result);
        expect(result.draft.images.map((image) => image.id)).toEqual(['i1', 'i2']);
        expect(new Set(result.draft.images.map((image) => image.partName)).size).toBe(1);
        expect(question.imageRefs).toEqual(['i1', 'i2']);
        expect(result.assets.size).toBe(2);
        expect(result.assets.get('i1')!.data).toBe(result.assets.get('i2')!.data);
    });
});
describe('build-fixtures — fail-closed answer marking', () => {
    it('buildConflictingMarkingDocx: ☑ and [x] on different options fail closed', () => {
        const result = parseDocxTest(buildConflictingMarkingDocx());
        const question = onlyQuestion(result);
        expect(question.answerMarking).toBeNull();
        expect(question.options.every((option) => option.isCorrect === false)).toBe(true);
        expect(question.missingCorrectAnswer).toBe(true);
        expect(question.answerMarkingCandidates.map((candidate) => candidate.kind)).toEqual(['unicode-checkbox', 'ascii']);
        expect(warningCodes(result)).toContain('mixed-answer-marking');
        expect(buildDraftValidity(result.draft).blocking.map((issue) => issue.code)).toContain('question-without-correct-answer');
    });
});
