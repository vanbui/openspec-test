import { describe, it } from "node:test";
import { expect } from "./expect";
import { checkDraftIntegrity, renderDraftText } from '../../../src/lms/docx/contract';
import { buildDocx, type DocxBlockSpec, type DocxRunSpec } from '../../../src/lms/docx/docx-writer';
import { extractDocument, type DocxInline, type DocxParagraph, type ExtractedDocument } from '../../../src/lms/docx/extract';
import { buildMultiImageOptionDocx, buildOptionImageDocx } from '../../../src/lms/docx/fixtures/build-fixtures';
import { buildDraft } from '../../../src/lms/docx/structure';
import { DocxImportError, formulaPlaceholder, imagePlaceholder, MAX_FORMULAS, MAX_IMAGES, MAX_QUESTIONS, type DocxParseWarningCode, type DraftQuestion, } from '../../../src/lms/docx/types';
import { openDocxZip } from '../../../src/lms/docx/zip-reader';
type InlineSpec = string | DocxInline;
interface ParaSpec {
    inlines: InlineSpec[];
    isListItem?: boolean;
}
function toInline(spec: InlineSpec): DocxInline {
    return typeof spec === 'string' ? { kind: 'text', text: spec, bold: false, font: null } : spec;
}
function boldText(text: string): DocxInline {
    return { kind: 'text', text, bold: true, font: null };
}
function P(inlines: InlineSpec[], isListItem?: boolean): ParaSpec {
    return { inlines, isListItem };
}
function textOfInlines(inlines: readonly DocxInline[]): string {
    const parts: string[] = [];
    for (const inline of inlines) {
        if (inline.kind === 'text') {
            parts.push(inline.text);
        }
        else if (inline.kind === 'sym') {
            parts.push(String.fromCharCode(inline.charCode));
        }
        else if (inline.kind === 'break') {
            parts.push('\n');
        }
    }
    return parts.join('');
}
function computeAllBold(inlines: readonly DocxInline[]): boolean {
    let sawContent = false;
    for (const inline of inlines) {
        if (inline.kind !== 'text' || inline.text.trim().length === 0) {
            continue;
        }
        if (!inline.bold) {
            return false;
        }
        sawContent = true;
    }
    return sawContent;
}
function docOf(specs: readonly (ParaSpec | string)[]): ExtractedDocument {
    const paragraphs: DocxParagraph[] = specs.map((spec, position) => {
        const normalized: ParaSpec = typeof spec === 'string' ? { inlines: [spec] } : spec;
        const inlines = normalized.inlines.map(toInline);
        return {
            index: position + 1,
            inlines,
            text: textOfInlines(inlines),
            allBold: computeAllBold(inlines),
            isListItem: normalized.isListItem === true,
        };
    });
    return {
        paragraphs,
        relationships: new Map(),
        contentTypeFor: () => 'image/png',
    };
}
function draftOf(specs: readonly (ParaSpec | string)[]) {
    return buildDraft(docOf(specs)).draft;
}
function codesOf(warnings: readonly {
    code: DocxParseWarningCode;
}[]): DocxParseWarningCode[] {
    return warnings.map((warning) => warning.code);
}
function catchImportError(fn: () => unknown): DocxImportError {
    let thrown: unknown;
    let threw = false;
    try {
        fn();
    }
    catch (err) {
        threw = true;
        thrown = err;
    }
    expect(threw).toBe(true);
    expect(thrown).toBeInstanceOf(DocxImportError);
    return thrown as DocxImportError;
}
function questionWithAttributes(attributes: string): {
    question: DraftQuestion;
    codes: DocxParseWarningCode[];
} {
    const draft = draftOf([
        'Test title: T',
        'Duration (min): 5',
        `【QUESTION】${attributes}`,
        'Body?',
        '☑ A. one',
        '☐ B. two',
    ]);
    return { question: draft.questions[0], codes: codesOf(draft.warnings) };
}
const PNG_BYTES = Buffer.from('89504e470d0a1a0a', 'hex');
function paragraphBlock(runs: DocxRunSpec[], listItem?: boolean): DocxBlockSpec {
    return { kind: 'paragraph', paragraph: { runs, listItem } };
}
function textBlock(text: string): DocxBlockSpec {
    return paragraphBlock([{ kind: 'text', text }]);
}
function draftOfDocx(blocks: readonly DocxBlockSpec[], media?: Parameters<typeof buildDocx>[0]['media']) {
    const buffer = buildDocx({ blocks: blocks.slice(), media });
    return buildDraft(extractDocument(openDocxZip(buffer)));
}
describe('buildDraft — canonical happy path', () => {
    const draft = draftOf([
        'Test title: Algebra Quiz',
        'Duration (min): 30',
        '【PASSAGE】',
        'Read the following passage.',
        '【PQUESTION】single · points: 2 · difficulty 3',
        'What is 1 + 1?',
        '☑ A. 2',
        '☐ B. 3',
        'Explanation: One plus one is two.',
        'KP: Addition; Arithmetic',
        '【QUESTION】multiple',
        'Which are even?',
        '☑ 2',
        '☑ 4',
        '☐ 5',
    ]);
    it('reads the header', () => {
        expect(draft.title).toBe('Algebra Quiz');
        expect(draft.durationSeconds).toBe(1800);
    });
    it('builds one passage holding one question', () => {
        expect(draft.passages).toHaveLength(1);
        expect(draft.passages[0].body).toBe('Read the following passage.');
        expect(draft.passages[0].imageRefs).toEqual([]);
        expect(draft.passages[0].questions).toHaveLength(1);
    });
    it('builds the passage question in full', () => {
        const question = draft.passages[0].questions[0];
        expect(question.questionType).toBe('single');
        expect(question.body).toBe('What is 1 + 1?');
        expect(question.points).toBe(2);
        expect(question.difficulty).toBe(3);
        expect(question.explanation).toBe('One plus one is two.');
        expect(question.knowledgePoints).toEqual([
            { name: 'Addition', kpMatch: 'unmatched', documentId: null },
            { name: 'Arithmetic', kpMatch: 'unmatched', documentId: null },
        ]);
        expect(question.options).toEqual([
            { text: '2', isCorrect: true },
            { text: '3', isCorrect: false },
        ]);
        expect(question.answerMarking).toBe('unicode-checkbox');
        expect(question.answerMarkingCandidates).toEqual([
            { kind: 'unicode-checkbox', completeness: 'complete', correctOptionIndexes: [0] },
        ]);
        expect(question.missingCorrectAnswer).toBe(false);
        expect(question.imageRefs).toEqual([]);
    });
    it('builds the standalone question', () => {
        expect(draft.questions).toHaveLength(1);
        const question = draft.questions[0];
        expect(question.questionType).toBe('multiple');
        expect(question.body).toBe('Which are even?');
        expect(question.points).toBe(1);
        expect(question.difficulty).toBeNull();
        expect(question.explanation).toBe('');
        expect(question.options.map((option) => option.isCorrect)).toEqual([true, true, false]);
    });
    it('numbers questions with one global 1-based sequence', () => {
        expect(draft.passages[0].questions[0].order).toBe(1);
        expect(draft.questions[0].order).toBe(2);
    });
    it('emits no warnings', () => {
        expect(draft.warnings).toEqual([]);
    });
    it('keeps `order` unique and globally ascending across several passages', () => {
        const many = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】',
            'p1',
            '【PQUESTION】',
            'q1?',
            '☑ A. a',
            '☐ B. b',
            '【PQUESTION】',
            'q2?',
            '☑ A. a',
            '☐ B. b',
            '【PASSAGE】',
            'p2',
            '【PQUESTION】',
            'q3?',
            '☑ A. a',
            '☐ B. b',
            '【QUESTION】',
            'q4?',
            '☑ A. a',
            '☐ B. b',
        ]);
        const orders = [
            ...many.passages.flatMap((passage) => passage.questions.map((question) => question.order)),
            ...many.questions.map((question) => question.order),
        ];
        expect(orders).toEqual([1, 2, 3, 4]);
        expect(new Set(orders).size).toBe(orders.length);
    });
});
describe('buildDraft — markers', () => {
    it('accepts the ASCII marker forms, case-insensitively', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '[PASSAGE]',
            'passage body',
            '[pq]',
            'q1?',
            '☑ A. a',
            '☐ B. b',
            '[Question]',
            'q2?',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.passages).toHaveLength(1);
        expect(draft.passages[0].questions).toHaveLength(1);
        expect(draft.questions).toHaveLength(1);
        expect(codesOf(draft.warnings)).toEqual([]);
    });
    it('tolerates whitespace around a marker', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '   【QUESTION】  single ',
            'q?',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.questions).toHaveLength(1);
        expect(draft.questions[0].questionType).toBe('single');
    });
    it('does not mistake an ASCII option marker for a block marker', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'q?', '[x] a', '[ ] b']);
        expect(draft.questions).toHaveLength(1);
        expect(draft.questions[0].options).toEqual([
            { text: 'a', isCorrect: true },
            { text: 'b', isCorrect: false },
        ]);
    });
    it('treats a 【PQUESTION】 before any passage as standalone and warns', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【PQUESTION】', 'q?', '☑ A. a', '☐ B. b']);
        expect(draft.passages).toEqual([]);
        expect(draft.questions).toHaveLength(1);
        expect(codesOf(draft.warnings)).toEqual(['orphan-question-block']);
        expect(draft.warnings[0].questionOrder).toBe(1);
        expect(draft.warnings[0].paragraph).toBe(3);
    });
    it('treats a standalone 【Q】 as a question, not an orphan passage question', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【Q】', 'q?', '☑ A. a', '☐ B. b']);
        expect(draft.passages).toEqual([]);
        expect(draft.questions).toHaveLength(1);
        expect(codesOf(draft.warnings)).toEqual([]);
    });
    it('closes the current passage at a 【QUESTION】', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】',
            'p',
            '【PQUESTION】',
            'q1?',
            '☑ A. a',
            '☐ B. b',
            '【QUESTION】',
            'q2?',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.passages[0].questions).toHaveLength(1);
        expect(draft.questions).toHaveLength(1);
    });
    it('closes the current passage at a 【Q】, same as 【QUESTION】', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】',
            'p',
            '【PQUESTION】',
            'q1?',
            '☑ A. a',
            '☐ B. b',
            '【Q】',
            'q2?',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.passages[0].questions).toHaveLength(1);
        expect(draft.questions).toHaveLength(1);
        expect(codesOf(draft.warnings)).toEqual([]);
    });
    it('attaches a 【PQ】 child to the current passage', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】',
            'p',
            '【PQ】',
            'q?',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.passages).toHaveLength(1);
        expect(draft.passages[0].questions).toHaveLength(1);
        expect(draft.questions).toEqual([]);
        expect(codesOf(draft.warnings)).toEqual([]);
    });
    it('parses pipe-separated attributes on a 【PQUESTION】 marker', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】',
            'p',
            '【PQUESTION】 single | 2 pts | difficulty 2',
            'q?',
            '☑ A. a',
            '☐ B. b',
        ]);
        const question = draft.passages[0].questions[0];
        expect(question.questionType).toBe('single');
        expect(question.points).toBe(2);
        expect(question.difficulty).toBe(2);
    });
    it('keeps a passage that has no questions and warns', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】',
            'lonely passage',
            '【QUESTION】',
            'q?',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.passages).toHaveLength(1);
        expect(draft.passages[0].body).toBe('lonely passage');
        expect(draft.passages[0].questions).toEqual([]);
        expect(codesOf(draft.warnings)).toContain('passage-without-questions');
    });
    it('warns on text after a 【PASSAGE】 marker', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】leftover',
            'p',
            '【PQUESTION】',
            'q?',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(codesOf(draft.warnings)).toContain('unknown-attribute');
    });
    it('produces an otherwise-valid empty draft when there are no questions at all', () => {
        const draft = draftOf(['Test title: Empty', 'Duration (min): 10']);
        expect(draft.title).toBe('Empty');
        expect(draft.durationSeconds).toBe(600);
        expect(draft.passages).toEqual([]);
        expect(draft.questions).toEqual([]);
        expect(draft.formulas).toEqual([]);
        expect(draft.images).toEqual([]);
        expect(codesOf(draft.warnings)).toEqual(['no-questions']);
    });
});
describe('buildDraft — header', () => {
    const tail = ['【QUESTION】', 'q?', '☑ A. a', '☐ B. b'];
    it('warns when the title is missing', () => {
        const draft = draftOf(['Duration (min): 5', ...tail]);
        expect(draft.title).toBe('');
        expect(codesOf(draft.warnings)).toContain('missing-title');
    });
    it('warns when the duration is missing', () => {
        const draft = draftOf(['Test title: T', ...tail]);
        expect(draft.durationSeconds).toBe(0);
        expect(codesOf(draft.warnings)).toContain('missing-duration');
    });
    it('warns and falls back to 0 for a non-numeric duration', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): soon', ...tail]);
        expect(draft.durationSeconds).toBe(0);
        expect(codesOf(draft.warnings)).toContain('invalid-duration');
        expect(codesOf(draft.warnings)).not.toContain('missing-duration');
    });
    it('warns and falls back to 0 for a non-positive duration', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 0', ...tail]);
        expect(draft.durationSeconds).toBe(0);
        expect(codesOf(draft.warnings)).toContain('invalid-duration');
    });
    it('warns and falls back to 0 for a duration that overflows once converted to seconds', () => {
        const draft = draftOf(['Test title: T', `Duration (min): 1${'0'.repeat(308)}`, ...tail]);
        expect(draft.durationSeconds).toBe(0);
        expect(codesOf(draft.warnings)).toContain('invalid-duration');
    });
    it('warns and falls back to 0 for a duration beyond 24 hours', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 1441', ...tail]);
        expect(draft.durationSeconds).toBe(0);
        expect(codesOf(draft.warnings)).toContain('invalid-duration');
    });
    it('accepts a duration of exactly 24 hours', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 1440', ...tail]);
        expect(draft.durationSeconds).toBe(86400);
        expect(codesOf(draft.warnings)).not.toContain('invalid-duration');
    });
    it('accepts `Duration:` without the (min) part', () => {
        const draft = draftOf(['Test title: T', 'Duration: 15', ...tail]);
        expect(draft.durationSeconds).toBe(900);
    });
    it('accepts a trailing unit on the duration and rounds the minutes', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 12.4 minutes', ...tail]);
        expect(draft.durationSeconds).toBe(720);
    });
    it('accepts the full-width colon', () => {
        const draft = draftOf(['Test title：Full Width', 'Duration (min)：25', ...tail]);
        expect(draft.title).toBe('Full Width');
        expect(draft.durationSeconds).toBe(1500);
    });
    it('tolerates non-breaking spaces', () => {
        const draft = draftOf(['Test\u00a0title:\u00a0NBSP Test', 'Duration\u00a0(min):\u00a020', ...tail]);
        expect(draft.title).toBe('NBSP Test');
        expect(draft.durationSeconds).toBe(1200);
    });
    it('drops stray text before the first marker and warns', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', 'Please fill this in carefully.', ...tail]);
        const warning = draft.warnings.find((candidate) => candidate.code === 'text-outside-block')!;
        expect(warning).toBeDefined();
        expect(warning.paragraph).toBe(3);
    });
});
describe('buildDraft — attribute grammar', () => {
    it('accepts every declared question-type form', () => {
        expect(questionWithAttributes('single').question.questionType).toBe('single');
        expect(questionWithAttributes('multiple').question.questionType).toBe('multiple');
        expect(questionWithAttributes('multi').question.questionType).toBe('multiple');
        expect(questionWithAttributes('multiple choice').question.questionType).toBe('multiple');
        expect(questionWithAttributes('Single Choice').question.questionType).toBe('single');
    });
    it('accepts every points form', () => {
        expect(questionWithAttributes('2 pts').question.points).toBe(2);
        expect(questionWithAttributes('1 pt').question.points).toBe(1);
        expect(questionWithAttributes('3 points').question.points).toBe(3);
        expect(questionWithAttributes('points: 3').question.points).toBe(3);
        expect(questionWithAttributes('point 4').question.points).toBe(4);
    });
    it('accepts every difficulty form', () => {
        expect(questionWithAttributes('difficulty 2').question.difficulty).toBe(2);
        expect(questionWithAttributes('diff: 4').question.difficulty).toBe(4);
        expect(questionWithAttributes('Difficulty：5').question.difficulty).toBe(5);
    });
    it('accepts the separators · | , ; and /', () => {
        for (const separator of ['·', '|', ',', ';', '/']) {
            const { question, codes } = questionWithAttributes(`single${separator}points: 2${separator}difficulty 3`);
            expect(question.questionType).toBe('single');
            expect(question.points).toBe(2);
            expect(question.difficulty).toBe(3);
            expect(codes).toEqual([]);
        }
    });
    it('does not split `multiple choice` or `points: N` on whitespace', () => {
        const { question, codes } = questionWithAttributes('multiple choice points: 5');
        expect(question.questionType).toBe('multiple');
        expect(question.points).toBe(5);
        expect(codes).toEqual([]);
    });
    it('keeps the first of a duplicated attribute and warns', () => {
        const { question, codes } = questionWithAttributes('single multiple');
        expect(question.questionType).toBe('single');
        expect(codes).toEqual(['unknown-attribute']);
    });
    it('warns about an unrecognised token and ignores it', () => {
        const { question, codes } = questionWithAttributes('single wibble');
        expect(question.questionType).toBe('single');
        expect(codes).toEqual(['unknown-attribute']);
    });
    it('warns and falls back to 1 for invalid points', () => {
        const negative = questionWithAttributes('points: -2');
        expect(negative.question.points).toBe(1);
        expect(negative.codes).toContain('invalid-points');
        const fractional = questionWithAttributes('2.5 pts');
        expect(fractional.question.points).toBe(1);
        expect(fractional.codes).toContain('invalid-points');
    });
    it('rejects a points value too large to survive Save', () => {
        const huge = questionWithAttributes('100000000000000000000 pts');
        expect(huge.question.points).toBe(1);
        expect(huge.codes).toContain('invalid-points');
        const overInt32 = questionWithAttributes('2147483648 pts');
        expect(overInt32.question.points).toBe(1);
        expect(overInt32.codes).toContain('invalid-points');
        expect(questionWithAttributes('2147483647 pts').question.points).toBe(2147483647);
    });
    it('bounds a pathologically long attribute string instead of parsing all of it', () => {
        const attributes = '2 pts '.repeat(20000);
        const started = Date.now();
        const { question, codes } = questionWithAttributes(attributes);
        expect(Date.now() - started).toBeLessThan(5000);
        expect(question.points).toBe(2);
        expect(codes).toContain('unknown-attribute');
    });
    it('never lets one attribute rule manufacture a match for another', () => {
        const { question, codes } = questionWithAttributes('points: single 2');
        expect(question.questionType).toBe('single');
        expect(question.points).toBe(1);
        expect(codes).toContain('unknown-attribute');
    });
    it('warns and falls back to null for a difficulty outside 1-5', () => {
        const high = questionWithAttributes('difficulty 9');
        expect(high.question.difficulty).toBeNull();
        expect(high.codes).toContain('invalid-difficulty');
        const fractional = questionWithAttributes('difficulty 2.5');
        expect(fractional.question.difficulty).toBeNull();
        expect(fractional.codes).toContain('invalid-difficulty');
    });
    it('defaults points to 1 and difficulty to null', () => {
        const { question, codes } = questionWithAttributes('');
        expect(question.points).toBe(1);
        expect(question.difficulty).toBeNull();
        expect(codes).toEqual([]);
    });
    it('infers the question type from the answer marking when it is not declared', () => {
        const single = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'q?', '☑ A. a', '☐ B. b']);
        expect(single.questions[0].questionType).toBe('single');
        const multiple = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'q?',
            '☑ A. a',
            '☑ B. b',
            '☐ C. c',
        ]);
        expect(multiple.questions[0].questionType).toBe('multiple');
    });
    it('promotes a declared `single` with two ticks to `multiple` and warns', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】single',
            'q?',
            '☑ A. a',
            '☑ B. b',
            '☐ C. c',
        ]);
        expect(draft.questions[0].questionType).toBe('multiple');
        expect(codesOf(draft.warnings)).toContain('single-with-multiple-correct');
        const warning = draft.warnings.find((candidate) => candidate.code === 'single-with-multiple-correct')!;
        expect(warning.questionOrder).toBe(1);
    });
});
describe('buildDraft — option-section detection', () => {
    it('treats a prefix-less paragraph inside the option section as a continuation', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'q?',
            '☑ A. first option',
            'continued on a second line',
            '☐ B. second option',
        ]);
        expect(draft.questions[0].options).toEqual([
            { text: 'first option\ncontinued on a second line', isCorrect: true },
            { text: 'second option', isCorrect: false },
        ]);
    });
    it('keeps everything before the first option line as the body', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'line one',
            'line two',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.questions[0].body).toBe('line one\n\nline two');
        expect(draft.questions[0].options).toHaveLength(2);
    });
    it('infers options by position when the bold convention is evident', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'Which city is the capital of France?',
            P([boldText('Paris')]),
            'London',
            'Rome',
        ]);
        const question = draft.questions[0];
        expect(question.body).toBe('Which city is the capital of France?');
        expect(question.options).toEqual([
            { text: 'Paris', isCorrect: true },
            { text: 'London', isCorrect: false },
            { text: 'Rome', isCorrect: false },
        ]);
        expect(question.answerMarking).toBe('bold');
        expect(codesOf(draft.warnings)).toContain('options-inferred-by-position');
    });
    it('does not infer options by position when no trailing paragraph is bold', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'body?', 'one', 'two']);
        expect(draft.questions[0].options).toEqual([]);
        expect(draft.questions[0].body).toBe('body?\n\none\n\ntwo');
        expect(codesOf(draft.warnings)).toContain('question-without-options');
        expect(codesOf(draft.warnings)).not.toContain('options-inferred-by-position');
    });
    it('does not infer options by position when every trailing paragraph is bold', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'body?',
            P([boldText('one')]),
            P([boldText('two')]),
        ]);
        expect(draft.questions[0].options).toEqual([]);
        expect(codesOf(draft.warnings)).toContain('question-without-options');
    });
    it('does not infer options by position when a trailing paragraph is not a single line', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'body?',
            P([boldText('one')]),
            P(['two', { kind: 'break' }, 'and more']),
            'three',
        ]);
        expect(draft.questions[0].options).toEqual([]);
        expect(codesOf(draft.warnings)).toContain('question-without-options');
    });
    it('does not infer options by position from fewer than three paragraphs', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'body?', P([boldText('only')])]);
        expect(draft.questions[0].options).toEqual([]);
        expect(codesOf(draft.warnings)).toContain('question-without-options');
    });
    it('keeps an option whose text is empty after stripping and warns', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'q?', '☑ A.', '☐ B.']);
        expect(draft.questions[0].options).toEqual([
            { text: '', isCorrect: true },
            { text: '', isCorrect: false },
        ]);
        expect(codesOf(draft.warnings).filter((code) => code === 'empty-option-text')).toHaveLength(2);
    });
    it('warns when a question has fewer than two options', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'q?', '☑ A. only one']);
        expect(draft.questions[0].options).toHaveLength(1);
        expect(codesOf(draft.warnings)).toContain('question-too-few-options');
    });
    it('warns when a question has no body', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', '☑ A. a', '☐ B. b']);
        expect(draft.questions[0].body).toBe('');
        expect(codesOf(draft.warnings)).toContain('question-without-body');
    });
    it('records the answer-marking evidence and the missing-correct-answer flag', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'q?', '☐ A. a', '☐ B. b']);
        const question = draft.questions[0];
        expect(question.missingCorrectAnswer).toBe(true);
        expect(question.answerMarking).toBe('unicode-checkbox');
        expect(question.answerMarkingCandidates).toEqual([
            { kind: 'unicode-checkbox', completeness: 'complete', correctOptionIndexes: [] },
        ]);
        expect(codesOf(draft.warnings)).toContain('question-without-correct-answer');
        const warning = draft.warnings.find((candidate) => candidate.code === 'question-without-correct-answer')!;
        expect(warning.questionOrder).toBe(1);
    });
    it('records a fail-closed conflict from resolveAnswerMarking', () => {
        const draft = draftOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', 'q?', '☑ [ ] a', '☐ [x] b']);
        const question = draft.questions[0];
        expect(question.answerMarking).toBeNull();
        expect(question.options.map((option) => option.isCorrect)).toEqual([false, false]);
        expect(question.missingCorrectAnswer).toBe(true);
        expect(codesOf(draft.warnings)).toContain('mixed-answer-marking');
    });
});
describe('buildDraft — explanation and knowledge points', () => {
    it('collects an explanation spanning several paragraphs', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'q?',
            '☑ A. a',
            '☐ B. b',
            'Explanation: first part',
            'second part',
            'KP: Alpha',
        ]);
        expect(draft.questions[0].explanation).toBe('first part\n\nsecond part');
        expect(draft.questions[0].knowledgePoints).toEqual([{ name: 'Alpha', kpMatch: 'unmatched', documentId: null }]);
    });
    it('stops the explanation at the next option line', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'q?',
            'Explanation: mid-block note',
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.questions[0].explanation).toBe('mid-block note');
        expect(draft.questions[0].options).toHaveLength(2);
        expect(draft.questions[0].body).toBe('q?');
    });
    it('splits knowledge points on both semicolons, trims, drops empties and de-duplicates case-insensitively', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'q?',
            '☑ A. a',
            '☐ B. b',
            'KP:  Quadratic Equations ; trigonometry；QUADRATIC equations ; ; ',
        ]);
        expect(draft.questions[0].knowledgePoints).toEqual([
            { name: 'Quadratic Equations', kpMatch: 'unmatched', documentId: null },
            { name: 'trigonometry', kpMatch: 'unmatched', documentId: null },
        ]);
    });
    it('de-duplicates knowledge-point names that differ only in Unicode composition', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'q?',
            '☑ A. a',
            '☐ B. b',
            'KP: Café; Café',
        ]);
        expect(draft.questions[0].knowledgePoints).toEqual([{ name: 'Café', kpMatch: 'unmatched', documentId: null }]);
    });
    it('accepts the full-width colon after Explanation and KP', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            'q?',
            '☑ A. a',
            '☐ B. b',
            'Explanation：why',
            'KP：Alpha',
        ]);
        expect(draft.questions[0].explanation).toBe('why');
        expect(draft.questions[0].knowledgePoints).toHaveLength(1);
    });
});
describe('buildDraft — formulas', () => {
    it('substitutes a placeholder and registers the formula', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            P(['Solve ', { kind: 'omml', xml: '<m:oMath>x</m:oMath>', display: false }, ' now']),
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.questions[0].body).toBe(`Solve ${formulaPlaceholder('f1')} now`);
        expect(draft.formulas).toEqual([
            { id: 'f1', formulaSource: null, latex: '', display: false, ommlXml: '<m:oMath>x</m:oMath>' },
        ]);
    });
    it('marks an m:oMathPara formula as display and numbers formulas in document order', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            P(['a', { kind: 'omml', xml: '<m:oMath>inline</m:oMath>', display: false }]),
            P([{ kind: 'omml', xml: '<m:oMath>block</m:oMath>', display: true }]),
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.formulas.map((formula) => formula.id)).toEqual(['f1', 'f2']);
        expect(draft.formulas.map((formula) => formula.display)).toEqual([false, true]);
        expect(draft.questions[0].body).toBe(`a${formulaPlaceholder('f1')}\n\n${formulaPlaceholder('f2')}`);
    });
});
describe('buildDraft — images', () => {
    it('anchors an image in the text and records it in imageRefs', () => {
        const result = buildDraft(docOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            P(['See ', { kind: 'image', relationshipId: 'rId10' }]),
            '☑ A. a',
            '☐ B. b',
        ]));
        expect(result.draft.questions[0].body).toBe(`See ${imagePlaceholder('i1')}`);
        expect(result.draft.questions[0].imageRefs).toEqual(['i1']);
        expect(result.draft.images).toEqual([
            { id: 'i1', relationshipId: 'rId10', partName: '', contentType: '', byteSize: 0, uploadedFileId: null },
        ]);
        expect(result.imageOccurrences).toEqual([{ id: 'i1', relationshipId: 'rId10', paragraph: 4 }]);
    });
    it('creates one image per OCCURRENCE, even for the same relationship', () => {
        const result = buildDraft(docOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            P([{ kind: 'image', relationshipId: 'rId10' }, ' and ', { kind: 'image', relationshipId: 'rId10' }]),
            '☑ A. a',
            '☐ B. b',
        ]));
        expect(result.draft.images.map((image) => image.id)).toEqual(['i1', 'i2']);
        expect(result.draft.images.map((image) => image.relationshipId)).toEqual(['rId10', 'rId10']);
        expect(result.draft.questions[0].imageRefs).toEqual(['i1', 'i2']);
    });
    it('records images that belong to a passage body on the passage', () => {
        const result = buildDraft(docOf([
            'Test title: T',
            'Duration (min): 5',
            '【PASSAGE】',
            P(['figure ', { kind: 'image', relationshipId: 'rId10' }]),
            '【PQUESTION】',
            'q?',
            '☑ A. a',
            '☐ B. b',
        ]));
        expect(result.draft.passages[0].imageRefs).toEqual(['i1']);
        expect(result.draft.passages[0].questions[0].imageRefs).toEqual([]);
    });
    it('renders text with the anchors stripped', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            P(['before ', { kind: 'image', relationshipId: 'rId10' }, ' after']),
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(renderDraftText(draft.questions[0].body, draft.formulas)).toBe('before  after');
    });
});
describe('buildDraft — option-scoped images', () => {
    it('attaches the first image in an option to that option and keeps it out of question.imageRefs', () => {
        const result = buildDraft(extractDocument(openDocxZip(buildOptionImageDocx())));
        const question = result.draft.questions[0];
        expect(question.options[0]).toEqual({ text: '', isCorrect: true, imageRef: 'i1' });
        expect(question.options[0].text).not.toContain(imagePlaceholder('i1'));
        expect(question.options[1]).toEqual({ text: 'Circle', isCorrect: false });
        expect(question.imageRefs).toEqual([]);
        expect(codesOf(result.draft.warnings)).toEqual([]);
        expect(checkDraftIntegrity(result.draft)).toEqual([]);
    });
    it('warns for a multi-image option while keeping the later image and body image question-scoped', () => {
        const result = buildDraft(extractDocument(openDocxZip(buildMultiImageOptionDocx())));
        const question = result.draft.questions[0];
        expect(question.options[0]).toEqual({ text: `and ${imagePlaceholder('i3')}`, isCorrect: true, imageRef: 'i2' });
        expect(question.options[1]).toEqual({ text: 'Circle', isCorrect: false });
        expect(question.imageRefs).toEqual(['i1', 'i3']);
        expect(codesOf(result.draft.warnings)).toEqual(['option-multiple-images']);
        expect(checkDraftIntegrity(result.draft)).toEqual([]);
    });
});
describe('buildDraft — placeholder collisions', () => {
    it('strips a forged formula placeholder and warns', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            `evil ${formulaPlaceholder('f1')} text`,
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.questions[0].body).toBe('evil  text');
        expect(codesOf(draft.warnings)).toContain('placeholder-collision');
        const warning = draft.warnings.find((candidate) => candidate.code === 'placeholder-collision')!;
        expect(warning.paragraph).toBe(4);
    });
    it('strips a forged image anchor split across runs', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            P(['evil ⟦image:', 'i1⟧ text']),
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.questions[0].body).toBe('evil  text');
        expect(codesOf(draft.warnings)).toContain('placeholder-collision');
    });
    it('keeps a real placeholder that sits next to a forged one', () => {
        const draft = draftOf([
            'Test title: T',
            'Duration (min): 5',
            '【QUESTION】',
            P([`${formulaPlaceholder('f9')} `, { kind: 'omml', xml: '<m:oMath>x</m:oMath>', display: false }]),
            '☑ A. a',
            '☐ B. b',
        ]);
        expect(draft.questions[0].body).toBe(formulaPlaceholder('f1'));
        expect(draft.formulas).toHaveLength(1);
    });
});
describe('buildDraft — caps', () => {
    it('throws document-too-complex beyond MAX_QUESTIONS questions', () => {
        const specs: string[] = ['Test title: T', 'Duration (min): 5'];
        for (let i = 0; i <= MAX_QUESTIONS; i++) {
            specs.push('【QUESTION】');
        }
        const error = catchImportError(() => buildDraft(docOf(specs)));
        expect(error.code).toBe('document-too-complex');
    });
    it('throws document-too-complex beyond MAX_FORMULAS equations', () => {
        const inlines: InlineSpec[] = [];
        for (let i = 0; i <= MAX_FORMULAS; i++) {
            inlines.push({ kind: 'omml', xml: '<m:oMath/>', display: false });
        }
        const error = catchImportError(() => buildDraft(docOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', P(inlines), '☑ A. a', '☐ B. b'])));
        expect(error.code).toBe('document-too-complex');
    });
    it('throws document-too-complex beyond MAX_IMAGES images', () => {
        const inlines: InlineSpec[] = [];
        for (let i = 0; i <= MAX_IMAGES; i++) {
            inlines.push({ kind: 'image', relationshipId: 'rId10' });
        }
        const error = catchImportError(() => buildDraft(docOf(['Test title: T', 'Duration (min): 5', '【QUESTION】', P(inlines), '☑ A. a', '☐ B. b'])));
        expect(error.code).toBe('document-too-complex');
    });
});
describe('buildDraft — through a real .docx package', () => {
    it('parses a Word-shaped document with a passage, a question and a standalone question', () => {
        const { draft } = draftOfDocx([
            textBlock('Test title: Word Fixture'),
            textBlock('Duration (min): 45'),
            textBlock('【PASSAGE】'),
            textBlock('The passage text.'),
            textBlock('【PQUESTION】single · 2 pts'),
            textBlock('Passage question?'),
            paragraphBlock([
                { kind: 'sym', font: 'Wingdings', charCode: 0xf0fe },
                { kind: 'text', text: ' A. right' },
            ]),
            paragraphBlock([
                { kind: 'sym', font: 'Wingdings', charCode: 0xf0a8 },
                { kind: 'text', text: ' B. wrong' },
            ]),
            textBlock('Explanation: because'),
            textBlock('KP: Reading'),
            textBlock('【QUESTION】'),
            textBlock('Standalone?'),
            textBlock('[x] yes'),
            textBlock('[ ] no'),
        ]);
        expect(draft.title).toBe('Word Fixture');
        expect(draft.durationSeconds).toBe(2700);
        expect(draft.passages).toHaveLength(1);
        const passageQuestion = draft.passages[0].questions[0];
        expect(passageQuestion.order).toBe(1);
        expect(passageQuestion.points).toBe(2);
        expect(passageQuestion.answerMarking).toBe('wingdings');
        expect(passageQuestion.options).toEqual([
            { text: 'right', isCorrect: true },
            { text: 'wrong', isCorrect: false },
        ]);
        expect(passageQuestion.explanation).toBe('because');
        expect(passageQuestion.knowledgePoints).toHaveLength(1);
        const standalone = draft.questions[0];
        expect(standalone.order).toBe(2);
        expect(standalone.answerMarking).toBe('ascii');
        expect(standalone.options).toEqual([
            { text: 'yes', isCorrect: true },
            { text: 'no', isCorrect: false },
        ]);
    });
    it('carries OMML formulas and image occurrences out of a real package', () => {
        const result = draftOfDocx([
            textBlock('Test title: Media'),
            textBlock('Duration (min): 10'),
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'text', text: 'Solve ' },
                { kind: 'omml', xml: '<m:r><m:t>x</m:t></m:r>' },
                { kind: 'text', text: ' with ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ], [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }]);
        expect(result.draft.formulas).toHaveLength(1);
        expect(result.draft.formulas[0].ommlXml).toContain('m:oMath');
        expect(result.draft.formulas[0].latex).toBe('');
        expect(result.draft.formulas[0].formulaSource).toBeNull();
        expect(result.draft.questions[0].body).toBe(`Solve ${formulaPlaceholder('f1')} with ${imagePlaceholder('i1')}`);
        expect(result.imageOccurrences).toEqual([{ id: 'i1', relationshipId: 'rId10', paragraph: 4 }]);
    });
    it('treats Word list numbering as an option marker', () => {
        const { draft } = draftOfDocx([
            textBlock('Test title: Lists'),
            textBlock('Duration (min): 10'),
            textBlock('【QUESTION】'),
            textBlock('Pick one'),
            paragraphBlock([{ kind: 'text', text: 'first', bold: true }], true),
            paragraphBlock([{ kind: 'text', text: 'second' }], true),
        ]);
        expect(draft.questions[0].body).toBe('Pick one');
        expect(draft.questions[0].options).toEqual([
            { text: 'first', isCorrect: true },
            { text: 'second', isCorrect: false },
        ]);
        expect(draft.questions[0].answerMarking).toBe('bold');
    });
});
