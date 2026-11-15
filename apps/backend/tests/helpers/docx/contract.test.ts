import { describe, it } from "node:test";
import { expect } from "./expect";
import { buildDraftValidity, buildParseReport, checkDraftIntegrity, draftTextOwners, draftTextsOf, isResolvedFormula, mapDraftTexts, renderDraftText, withRecomputedReport, } from '../../../src/lms/docx/contract';
import { DocxImportDraft, DraftFormula, DraftImage, DraftQuestion, FORMULA_PLACEHOLDER_PATTERN, formulaPlaceholder, IMAGE_PLACEHOLDER_PATTERN, imagePlaceholder, } from '../../../src/lms/docx/types';
describe('formulaPlaceholder / imagePlaceholder', () => {
    it('builds the documented placeholder tokens', () => {
        expect(formulaPlaceholder('f1')).toBe('⟦formula:f1⟧');
        expect(imagePlaceholder('i1')).toBe('⟦image:i1⟧');
    });
    it('round-trips through the matching pattern (id extracted in group 1)', () => {
        const formulaText = `before ${formulaPlaceholder('f1')} after`;
        const formulaMatch = new RegExp(FORMULA_PLACEHOLDER_PATTERN.source, FORMULA_PLACEHOLDER_PATTERN.flags).exec(formulaText);
        expect(formulaMatch?.[1]).toBe('f1');
        const imageText = `before ${imagePlaceholder('i1')} after`;
        const imageMatch = new RegExp(IMAGE_PLACEHOLDER_PATTERN.source, IMAGE_PLACEHOLDER_PATTERN.flags).exec(imageText);
        expect(imageMatch?.[1]).toBe('i1');
    });
    it('the exported g-flag patterns give identical results across repeated calls (lastIndex statelessness)', () => {
        const text = `${formulaPlaceholder('f1')} and ${formulaPlaceholder('f2')}`;
        const firstRun = text.match(FORMULA_PLACEHOLDER_PATTERN);
        const secondRun = text.match(FORMULA_PLACEHOLDER_PATTERN);
        const thirdRun = text.match(FORMULA_PLACEHOLDER_PATTERN);
        expect(firstRun).toEqual([formulaPlaceholder('f1'), formulaPlaceholder('f2')]);
        expect(secondRun).toEqual(firstRun);
        expect(thirdRun).toEqual(firstRun);
    });
});
function inlineFormula(id: string, latex: string): DraftFormula {
    return { id, formulaSource: latex ? 'omml' : null, latex, display: false };
}
function displayFormula(id: string, latex: string): DraftFormula {
    return { id, formulaSource: latex ? 'omml' : null, latex, display: true };
}
describe('renderDraftText', () => {
    it('replaces an inline (display:false) resolved formula with \\( ... \\)', () => {
        const text = `Solve ${formulaPlaceholder('f1')} for x.`;
        const result = renderDraftText(text, [inlineFormula('f1', 'x^2')]);
        expect(result).toBe('Solve \\(x^2\\) for x.');
    });
    it('replaces a display (display:true) resolved formula with \\[ ... \\]', () => {
        const text = `${formulaPlaceholder('f1')}`;
        const result = renderDraftText(text, [displayFormula('f1', 'x^2')]);
        expect(result).toBe('\\[x^2\\]');
    });
    it('leaves the placeholder untouched when the formula latex is empty (unresolved)', () => {
        const text = `Solve ${formulaPlaceholder('f1')} for x.`;
        const result = renderDraftText(text, [inlineFormula('f1', '')]);
        expect(result).toBe(text);
    });
    it('treats whitespace-only latex and latex without a formulaSource as unresolved', () => {
        const text = `Solve ${formulaPlaceholder('f1')} for x.`;
        const whitespace: DraftFormula = { id: 'f1', formulaSource: 'omml', latex: '   ', display: false };
        const sourceless: DraftFormula = { id: 'f1', formulaSource: null, latex: 'x^2', display: false };
        expect(renderDraftText(text, [whitespace])).toBe(text);
        expect(renderDraftText(text, [sourceless])).toBe(text);
        expect(isResolvedFormula(whitespace)).toBe(false);
        expect(isResolvedFormula(sourceless)).toBe(false);
    });
    it('does not let the image pass rewrite LaTeX that a formula substituted in', () => {
        const latex = '\\text{⟦image:i1⟧}';
        const text = `Solve ${formulaPlaceholder('f1')} now`;
        const result = renderDraftText(text, [{ id: 'f1', formulaSource: 'vision', latex, display: false }]);
        expect(result).toBe(`Solve \\(${latex}\\) now`);
    });
    it('leaves the placeholder untouched when the id is not in the formulas list at all', () => {
        const text = `Solve ${formulaPlaceholder('unknown')} for x.`;
        const result = renderDraftText(text, []);
        expect(result).toBe(text);
    });
    it('removes every image anchor unconditionally', () => {
        const text = `See ${imagePlaceholder('i1')} and ${imagePlaceholder('i2')} above.`;
        const result = renderDraftText(text, []);
        expect(result).toBe('See  and  above.');
    });
    it('handles a mix of resolved formula, unresolved formula, and image anchors in one pass', () => {
        const text = `${formulaPlaceholder('f1')} ${formulaPlaceholder('f2')} ${imagePlaceholder('i1')}`;
        const result = renderDraftText(text, [inlineFormula('f1', 'a+b'), inlineFormula('f2', '')]);
        expect(result).toBe(`\\(a+b\\) ${formulaPlaceholder('f2')} `);
    });
    it('is pure: does not mutate the text argument or the formulas array/objects', () => {
        const formulas = [inlineFormula('f1', 'a+b')];
        const formulasCopy = JSON.parse(JSON.stringify(formulas));
        const text = `${formulaPlaceholder('f1')}`;
        renderDraftText(text, formulas);
        expect(formulas).toEqual(formulasCopy);
    });
    it('gives identical results across repeated calls (no stateful regex leakage)', () => {
        const text = `${formulaPlaceholder('f1')} ${formulaPlaceholder('f1')}`;
        const formulas = [inlineFormula('f1', 'x')];
        expect(renderDraftText(text, formulas)).toBe(renderDraftText(text, formulas));
    });
});
function baseQuestion(overrides: Partial<DraftQuestion> = {}): DraftQuestion {
    return {
        questionType: 'single',
        body: 'What is 1+1?',
        explanation: '',
        points: 1,
        difficulty: null,
        order: 1,
        imageRefs: [],
        knowledgePoints: [],
        options: [
            { text: '1', isCorrect: false },
            { text: '2', isCorrect: true },
        ],
        answerMarking: 'ascii',
        answerMarkingCandidates: [],
        missingCorrectAnswer: false,
        ...overrides,
    };
}
function emptyDraftWithoutReport(overrides: Partial<Omit<DocxImportDraft, 'report'>> = {}): Omit<DocxImportDraft, 'report'> {
    return {
        title: 'Test',
        durationSeconds: 600,
        passages: [],
        questions: [],
        formulas: [],
        images: [],
        warnings: [],
        ...overrides,
    };
}
describe('draftTextsOf', () => {
    it('a question owns body, explanation AND every option text, in that order', () => {
        const question = baseQuestion({
            order: 7,
            body: 'B',
            explanation: 'E',
            options: [
                { text: 'O1', isCorrect: false },
                { text: 'O2', isCorrect: true },
            ],
        });
        expect(draftTextsOf(question)).toEqual([
            { ownerKind: 'question', questionOrder: 7, field: 'body', text: 'B' },
            { ownerKind: 'question', questionOrder: 7, field: 'explanation', text: 'E' },
            { ownerKind: 'question', questionOrder: 7, field: 'option', optionIndex: 0, text: 'O1' },
            { ownerKind: 'question', questionOrder: 7, field: 'option', optionIndex: 1, text: 'O2' },
        ]);
    });
    it('a passage owns its body only', () => {
        expect(draftTextsOf({ body: 'P', imageRefs: ['i1'], questions: [] })).toEqual([
            { ownerKind: 'passage', field: 'body', text: 'P' },
        ]);
    });
});
describe('draftTextOwners / mapDraftTexts', () => {
    const draft = emptyDraftWithoutReport({
        passages: [
            {
                body: 'passage body',
                imageRefs: ['i1'],
                questions: [
                    baseQuestion({
                        order: 1,
                        body: 'pq body',
                        explanation: 'pq explanation',
                        imageRefs: ['i2'],
                        options: [
                            { text: 'pq option a', isCorrect: true },
                            { text: 'pq option b', isCorrect: false },
                        ],
                    }),
                ],
            },
        ],
        questions: [
            baseQuestion({
                order: 2,
                body: 'sq body',
                explanation: '',
                imageRefs: [],
                options: [
                    { text: 'sq option a', isCorrect: true },
                    { text: 'sq option b', isCorrect: false },
                ],
            }),
        ],
    });
    it('enumerates every owner in document order with its imageRefs', () => {
        expect(draftTextOwners(draft).map((owner) => [owner.kind, owner.questionOrder, owner.imageRefs])).toEqual([
            ['passage', undefined, ['i1']],
            ['question', 1, ['i2']],
            ['question', 2, []],
        ]);
    });
    it('mapDraftTexts visits option texts too — the field an ad-hoc traversal forgets', () => {
        expect(mapDraftTexts(draft, (entry) => entry.text)).toEqual([
            'passage body',
            'pq body',
            'pq explanation',
            'pq option a',
            'pq option b',
            'sq body',
            '',
            'sq option a',
            'sq option b',
        ]);
    });
});
describe('buildParseReport', () => {
    it('counts passages, and questions across both standalone and passage questions', () => {
        const draft = emptyDraftWithoutReport({
            passages: [{ body: 'Passage body', imageRefs: [], questions: [baseQuestion({ order: 1 })] }],
            questions: [baseQuestion({ order: 2 }), baseQuestion({ order: 3 })],
        });
        const report = buildParseReport(draft);
        expect(report.passages).toBe(1);
        expect(report.questions).toBe(3);
    });
    it('buckets formulas: omml/vision counted only when latex is non-empty and formulaSource matches; everything else unresolved', () => {
        const draft = emptyDraftWithoutReport({
            formulas: [
                { id: 'f1', formulaSource: 'omml', latex: 'x^2', display: false },
                { id: 'f2', formulaSource: 'vision', latex: 'y^2', display: false },
                { id: 'f3', formulaSource: null, latex: '', display: false },
                { id: 'f4', formulaSource: null, latex: '', display: false, error: 'transcription failed' },
            ],
        });
        const report = buildParseReport(draft);
        expect(report.formulas).toEqual({ total: 4, omml: 1, vision: 1, unresolved: 2 });
        expect(report.formulas.omml + report.formulas.vision + report.formulas.unresolved).toBe(report.formulas.total);
    });
    it('assertion: omml + vision + unresolved === total holds for an arbitrary enriched draft', () => {
        const draft = emptyDraftWithoutReport({
            formulas: [
                { id: 'f1', formulaSource: 'omml', latex: 'a', display: false },
                { id: 'f2', formulaSource: 'omml', latex: 'b', display: true },
                { id: 'f3', formulaSource: 'vision', latex: 'c', display: false, fromImageId: 'i2' },
                { id: 'f4', formulaSource: null, latex: '', display: false, error: 'vision failed' },
                { id: 'f5', formulaSource: null, latex: '', display: false },
            ],
        });
        const report = buildParseReport(draft);
        expect(report.formulas.omml + report.formulas.vision + report.formulas.unresolved).toBe(report.formulas.total);
    });
    it('counts images: total, uploaded (non-null uploadedFileId), promotedToFormula (has promotedToFormulaId)', () => {
        const draft = emptyDraftWithoutReport({
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 10,
                    uploadedFileId: 42,
                },
                {
                    id: 'i2',
                    relationshipId: 'rId2',
                    partName: 'word/media/image2.png',
                    contentType: 'image/png',
                    byteSize: 20,
                    uploadedFileId: null,
                    promotedToFormulaId: 'f3',
                },
                {
                    id: 'i3',
                    relationshipId: 'rId3',
                    partName: 'word/media/image3.png',
                    contentType: 'image/png',
                    byteSize: 30,
                    uploadedFileId: null,
                },
            ],
        });
        const report = buildParseReport(draft);
        expect(report.images).toEqual({ total: 3, uploaded: 1, promotedToFormula: 1 });
    });
    it('counts knowledge points across all questions (standalone + in passages), bucketed by kpMatch', () => {
        const draft = emptyDraftWithoutReport({
            passages: [
                {
                    body: 'p',
                    imageRefs: [],
                    questions: [
                        baseQuestion({
                            order: 1,
                            knowledgePoints: [
                                { name: 'Fractions', kpMatch: 'exact', documentId: 'kp1' },
                                { name: 'Typo Topic', kpMatch: 'unmatched', documentId: null },
                            ],
                        }),
                    ],
                },
            ],
            questions: [
                baseQuestion({
                    order: 2,
                    knowledgePoints: [{ name: 'Algebra-ish', kpMatch: 'fuzzy', documentId: 'kp2' }],
                }),
            ],
        });
        const report = buildParseReport(draft);
        expect(report.knowledgePoints).toEqual({ total: 3, exact: 1, fuzzy: 1, unmatched: 1 });
        expect(report.knowledgePoints.exact + report.knowledgePoints.fuzzy + report.knowledgePoints.unmatched).toBe(report.knowledgePoints.total);
    });
    const noCorrectOption = [
        { text: '1', isCorrect: false },
        { text: '2', isCorrect: false },
    ];
    it('counts questionsWithoutCorrectAnswer from the options', () => {
        const draft = emptyDraftWithoutReport({
            questions: [
                baseQuestion({ order: 1, options: noCorrectOption, missingCorrectAnswer: true }),
                baseQuestion({ order: 2 }),
                baseQuestion({ order: 3, options: noCorrectOption, missingCorrectAnswer: true }),
            ],
        });
        const report = buildParseReport(draft);
        expect(report.questionsWithoutCorrectAnswer).toBe(2);
    });
    it('derives questionsWithoutCorrectAnswer from the options, not the stale missingCorrectAnswer flag', () => {
        const draft = emptyDraftWithoutReport({
            questions: [
                baseQuestion({ order: 1, missingCorrectAnswer: true }),
                baseQuestion({ order: 2, options: noCorrectOption, missingCorrectAnswer: false }),
            ],
        });
        const report = buildParseReport(draft);
        expect(report.questionsWithoutCorrectAnswer).toBe(1);
    });
    it('computes a full report over a realistic enriched draft (some omml, some vision, one failed, one promoted image)', () => {
        const draft = emptyDraftWithoutReport({
            title: 'Midterm',
            durationSeconds: 1800,
            passages: [
                {
                    body: `Read this ${imagePlaceholder('i1')}`,
                    imageRefs: ['i1'],
                    questions: [baseQuestion({ order: 1, missingCorrectAnswer: false })],
                },
            ],
            questions: [
                baseQuestion({
                    order: 2,
                    options: [
                        { text: '1', isCorrect: false },
                        { text: '2', isCorrect: false },
                    ],
                    missingCorrectAnswer: true,
                    knowledgePoints: [{ name: 'X', kpMatch: 'unmatched', documentId: null }],
                }),
            ],
            formulas: [
                { id: 'f1', formulaSource: 'omml', latex: 'a^2+b^2', display: false },
                { id: 'f2', formulaSource: 'vision', latex: 'c^2', display: false, fromImageId: 'i2' },
                { id: 'f3', formulaSource: null, latex: '', display: false, error: 'vision transcription failed' },
            ],
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 100,
                    uploadedFileId: 7,
                },
                {
                    id: 'i2',
                    relationshipId: 'rId2',
                    partName: 'word/media/image2.png',
                    contentType: 'image/png',
                    byteSize: 200,
                    uploadedFileId: null,
                    promotedToFormulaId: 'f2',
                },
            ],
        });
        const report = buildParseReport(draft);
        expect(report).toEqual({
            passages: 1,
            questions: 2,
            formulas: { total: 3, omml: 1, vision: 1, unresolved: 1 },
            images: { total: 2, uploaded: 1, promotedToFormula: 1 },
            knowledgePoints: { total: 1, exact: 0, fuzzy: 0, unmatched: 1 },
            questionsWithoutCorrectAnswer: 1,
        });
    });
});
function validQuestion(order: number): DraftQuestion {
    return {
        questionType: 'single',
        body: 'What is 1+1?',
        explanation: '',
        points: 1,
        difficulty: null,
        order,
        imageRefs: [],
        knowledgePoints: [],
        options: [
            { text: '1', isCorrect: false },
            { text: '2', isCorrect: true },
        ],
        answerMarking: 'ascii',
        answerMarkingCandidates: [],
        missingCorrectAnswer: false,
    };
}
function fullyValidDraft(): DocxImportDraft {
    const questions = [validQuestion(1)];
    return {
        title: 'Midterm',
        durationSeconds: 1800,
        passages: [],
        questions,
        formulas: [],
        images: [],
        warnings: [],
        report: buildParseReport({
            title: 'Midterm',
            durationSeconds: 1800,
            passages: [],
            questions,
            formulas: [],
            images: [],
            warnings: [],
        }),
    };
}
describe('withRecomputedReport', () => {
    it('brings a stale report back in line with the edited draft', () => {
        const base = fullyValidDraft();
        const edited: DocxImportDraft = {
            ...base,
            questions: [
                {
                    ...base.questions[0],
                    options: base.questions[0].options.map((option) => ({ ...option, isCorrect: false })),
                },
            ],
        };
        expect(edited.report.questionsWithoutCorrectAnswer).toBe(0);
        const refreshed = withRecomputedReport(edited);
        expect(refreshed.report.questionsWithoutCorrectAnswer).toBe(1);
        expect(edited.report.questionsWithoutCorrectAnswer).toBe(0);
    });
    it('agrees with buildDraftValidity after a correction', () => {
        const base = fullyValidDraft();
        const broken = withRecomputedReport({
            ...base,
            questions: [
                { ...base.questions[0], options: base.questions[0].options.map((o) => ({ ...o, isCorrect: false })) },
            ],
        });
        expect(broken.report.questionsWithoutCorrectAnswer).toBe(1);
        expect(buildDraftValidity(broken).canSave).toBe(false);
        const fixed = withRecomputedReport({ ...broken, questions: [validQuestion(1)] });
        expect(fixed.report.questionsWithoutCorrectAnswer).toBe(0);
        expect(buildDraftValidity(fixed).canSave).toBe(true);
    });
});
describe('buildDraftValidity', () => {
    it('a fully-valid draft returns canSave: true and no blocking issues', () => {
        const validity = buildDraftValidity(fullyValidDraft());
        expect(validity).toEqual({ canSave: true, blocking: [] });
    });
    it('missing-title: blank/whitespace-only title', () => {
        const draft = { ...fullyValidDraft(), title: '   ' };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('missing-title');
    });
    it('missing-duration: durationSeconds <= 0', () => {
        const draft = { ...fullyValidDraft(), durationSeconds: 0 };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('missing-duration');
    });
    it('no-questions: zero questions in total (standalone + passages)', () => {
        const draft = { ...fullyValidDraft(), questions: [], passages: [] };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('no-questions');
    });
    it('question-without-body: body trims to empty, carries questionOrder', () => {
        const draft = { ...fullyValidDraft(), questions: [validQuestion(1), { ...validQuestion(2), body: '   ' }] };
        const validity = buildDraftValidity(draft);
        const issue = validity.blocking.find((b) => b.code === 'question-without-body');
        expect(issue).toBeDefined();
        expect(issue?.questionOrder).toBe(2);
    });
    it('invalid-order: order below 1, which the contract declares 1-based', () => {
        for (const order of [0, -3]) {
            const draft = { ...fullyValidDraft(), questions: [{ ...validQuestion(1), order }] };
            const validity = buildDraftValidity(draft);
            expect(validity.canSave).toBe(false);
            expect(validity.blocking.map((b) => b.code)).toContain('invalid-order');
        }
    });
    it('duplicate-question-order: reported for every question sharing the order', () => {
        const draft = { ...fullyValidDraft(), questions: [validQuestion(1), validQuestion(1), validQuestion(2)] };
        const duplicates = buildDraftValidity(draft).blocking.filter((b) => b.code === 'duplicate-question-order');
        expect(duplicates).toHaveLength(2);
        expect(duplicates.map((b) => b.location?.questionIndex)).toEqual([0, 1]);
    });
    it('duplicate-question-order: a passage question and a standalone question sharing an order', () => {
        const draft = {
            ...fullyValidDraft(),
            passages: [{ body: 'p', imageRefs: [], questions: [validQuestion(1)] }],
            questions: [validQuestion(1)],
        };
        expect(buildDraftValidity(draft).blocking.map((b) => b.code)).toContain('duplicate-question-order');
    });
    it('locates each blocking issue precisely enough for the review UI to highlight it', () => {
        const draft = {
            ...fullyValidDraft(),
            title: '  ',
            questions: [
                {
                    ...validQuestion(1),
                    options: [
                        { text: 'ok', isCorrect: true },
                        { text: '  ', isCorrect: false },
                    ],
                },
            ],
        };
        const blocking = buildDraftValidity(draft).blocking;
        expect(blocking.find((b) => b.code === 'missing-title')?.location).toEqual({ field: 'title' });
        const emptyOption = blocking.find((b) => b.code === 'empty-option-text');
        expect(emptyOption?.questionOrder).toBe(1);
        expect(emptyOption?.location).toEqual({
            ownerKind: 'question',
            questionIndex: 0,
            field: 'option',
            optionIndex: 1,
        });
    });
    it('rejects a body or option that renders to nothing once its image anchor is stripped', () => {
        const draft: DocxImportDraft = {
            ...fullyValidDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    body: imagePlaceholder('i1'),
                    imageRefs: ['i1'],
                    options: [
                        { text: imagePlaceholder('i2'), isCorrect: true },
                        { text: 'plain', isCorrect: false },
                    ],
                },
            ],
            images: [draftImage('i1', { uploadedFileId: 7 }), draftImage('i2', { uploadedFileId: 8 })],
        };
        const codes = buildDraftValidity(draft).blocking.map((b) => b.code);
        expect(codes).toContain('question-without-body');
        expect(codes).toContain('empty-option-text');
    });
    it('keeps a body whose only content is an UNRESOLVED formula, which still renders visibly', () => {
        const draft: DocxImportDraft = {
            ...fullyValidDraft(),
            questions: [{ ...validQuestion(1), body: formulaPlaceholder('f1') }],
            formulas: [{ id: 'f1', formulaSource: null, latex: '', display: false, ommlXml: '<m:oMath/>' }],
        };
        expect(buildDraftValidity(draft).blocking.map((b) => b.code)).not.toContain('question-without-body');
    });
    it('addresses a passage question by passageIndex + questionIndex, not by order', () => {
        const draft = {
            ...fullyValidDraft(),
            passages: [
                { body: 'p0', imageRefs: [], questions: [validQuestion(1)] },
                { body: 'p1', imageRefs: [], questions: [validQuestion(2), { ...validQuestion(3), body: '  ' }] },
            ],
            questions: [],
        };
        const issue = buildDraftValidity(draft).blocking.find((b) => b.code === 'question-without-body');
        expect(issue?.location).toEqual({ ownerKind: 'question', passageIndex: 1, questionIndex: 1, field: 'body' });
    });
    it('addresses an owner-derived image issue by its stable question index', () => {
        const draft: DocxImportDraft = {
            ...fullyValidDraft(),
            questions: [validQuestion(1), { ...validQuestion(2), body: `See ${imagePlaceholder('i1')}`, imageRefs: ['i1'] }],
            images: [draftImage('i1', { uploadedFileId: null })],
        };
        const issue = buildDraftValidity(draft).blocking.find((b) => b.code === 'image-not-uploaded');
        expect(issue?.location).toEqual({ ownerKind: 'question', questionIndex: 1, imageId: 'i1' });
    });
    it('question-too-few-options: fewer than 2 options', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [{ ...validQuestion(1), options: [{ text: 'only one', isCorrect: true }] }],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).toContain('question-too-few-options');
    });
    it('empty-option-text: an option whose text trims to empty', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    options: [
                        { text: '  ', isCorrect: false },
                        { text: 'valid', isCorrect: true },
                    ],
                },
            ],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).toContain('empty-option-text');
    });
    it('image-not-uploaded: a standalone option imageRef reports once at the option and never as an orphan', () => {
        const draft: DocxImportDraft = {
            ...fullyValidDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    imageRefs: [],
                    options: [
                        { text: '', isCorrect: true, imageRef: 'i1' },
                        { text: 'plain', isCorrect: false },
                    ],
                },
            ],
            images: [draftImage('i1', { uploadedFileId: null })],
        };
        const uploadIssues = buildDraftValidity(draft).blocking.filter((issue) => issue.code === 'image-not-uploaded');
        expect(uploadIssues).toEqual([
            {
                code: 'image-not-uploaded',
                message: 'The referenced image "i1" has not been uploaded yet.',
                questionOrder: 1,
                location: { ownerKind: 'question', questionIndex: 0, field: 'option', optionIndex: 0, imageId: 'i1' },
            },
        ]);
        expect(buildDraftValidity(draft).blocking.map((issue) => issue.code)).not.toContain('empty-option-text');
        expect(buildDraftValidity(draft).blocking.map((issue) => issue.code)).not.toContain('orphan-image');
    });
    it('image-not-uploaded: a passage question option imageRef carries passage/question/option coordinates', () => {
        const draft: DocxImportDraft = {
            ...fullyValidDraft(),
            passages: [
                {
                    body: 'passage',
                    imageRefs: [],
                    questions: [
                        {
                            ...validQuestion(1),
                            imageRefs: [],
                            options: [
                                { text: '', isCorrect: true, imageRef: 'i1' },
                                { text: 'plain', isCorrect: false },
                            ],
                        },
                    ],
                },
            ],
            questions: [],
            images: [draftImage('i1', { uploadedFileId: null })],
        };
        const issue = buildDraftValidity(draft).blocking.find((candidate) => candidate.code === 'image-not-uploaded');
        expect(issue).toEqual({
            code: 'image-not-uploaded',
            message: 'The referenced image "i1" has not been uploaded yet.',
            questionOrder: 1,
            location: {
                ownerKind: 'question',
                passageIndex: 0,
                questionIndex: 0,
                field: 'option',
                optionIndex: 0,
                imageId: 'i1',
            },
        });
    });
    it('an uploaded option imageRef is save-valid and integrity-valid', () => {
        const draft: DocxImportDraft = {
            ...fullyValidDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    imageRefs: [],
                    options: [
                        { text: '', isCorrect: true, imageRef: 'i1' },
                        { text: 'plain', isCorrect: false },
                    ],
                },
            ],
            images: [draftImage('i1', { uploadedFileId: 42 })],
        };
        expect(buildDraftValidity(draft)).toEqual({ canSave: true, blocking: [] });
        expect(checkDraftIntegrity(draft)).toEqual([]);
    });
    it('a corrected question is save-valid even though missingCorrectAnswer is still true', () => {
        const draft = { ...fullyValidDraft(), questions: [{ ...validQuestion(1), missingCorrectAnswer: true }] };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).not.toContain('question-without-correct-answer');
        expect(validity.canSave).toBe(true);
    });
    it('question-without-correct-answer: no option isCorrect even when missingCorrectAnswer is false', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    missingCorrectAnswer: false,
                    options: [
                        { text: '1', isCorrect: false },
                        { text: '2', isCorrect: false },
                    ],
                },
            ],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).toContain('question-without-correct-answer');
    });
    it('single-with-multiple-correct: questionType single with more than one correct option', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    questionType: 'single' as const,
                    options: [
                        { text: '1', isCorrect: true },
                        { text: '2', isCorrect: true },
                    ],
                },
            ],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).toContain('single-with-multiple-correct');
    });
    it('unresolved-formula: a formula referenced by a placeholder in the draft text still has empty latex', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [{ ...validQuestion(1), body: `What is ${formulaPlaceholder('f1')}?` }],
            formulas: [{ id: 'f1', formulaSource: null, latex: '', display: false }],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).toContain('unresolved-formula');
    });
    it('does not flag unresolved-formula when the referenced formula has non-empty latex', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [{ ...validQuestion(1), body: `What is ${formulaPlaceholder('f1')}?` }],
            formulas: [{ id: 'f1', formulaSource: 'omml' as const, latex: 'x', display: false }],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).not.toContain('unresolved-formula');
    });
    it('image-not-uploaded: an imageRef resolves to an image with uploadedFileId null and no promotedToFormulaId', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [{ ...validQuestion(1), imageRefs: ['i1'], body: `See ${imagePlaceholder('i1')}` }],
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 10,
                    uploadedFileId: null,
                },
            ],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).toContain('image-not-uploaded');
    });
    it('does not flag image-not-uploaded for a promoted (never-to-be-uploaded) image', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [{ ...validQuestion(1), imageRefs: ['i1'], body: `See ${imagePlaceholder('i1')}` }],
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 10,
                    uploadedFileId: null,
                    promotedToFormulaId: 'f9',
                },
            ],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.blocking.map((b) => b.code)).not.toContain('image-not-uploaded');
    });
    it('invalid-duration: a fractional durationSeconds the payload validator would reject', () => {
        const validity = buildDraftValidity({ ...fullyValidDraft(), durationSeconds: 1800.5 });
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('invalid-duration');
    });
    it('invalid-duration: NaN / Infinity durations (which are not even JSON-safe)', () => {
        for (const durationSeconds of [Number.NaN, Number.POSITIVE_INFINITY]) {
            const validity = buildDraftValidity({ ...fullyValidDraft(), durationSeconds });
            expect(validity.canSave).toBe(false);
            expect(validity.blocking.map((b) => b.code)).toContain('invalid-duration');
        }
    });
    it('invalid-points: fractional or negative points', () => {
        for (const points of [1.5, -1, Number.NaN]) {
            const draft = { ...fullyValidDraft(), questions: [{ ...validQuestion(1), points }] };
            const validity = buildDraftValidity(draft);
            expect(validity.canSave).toBe(false);
            expect(validity.blocking.map((b) => b.code)).toContain('invalid-points');
        }
    });
    it('invalid-difficulty: out of the 1-5 range or fractional; null stays valid', () => {
        for (const difficulty of [0, 6, 2.5]) {
            const draft = { ...fullyValidDraft(), questions: [{ ...validQuestion(1), difficulty }] };
            const validity = buildDraftValidity(draft);
            expect(validity.canSave).toBe(false);
            expect(validity.blocking.map((b) => b.code)).toContain('invalid-difficulty');
        }
        expect(buildDraftValidity({ ...fullyValidDraft(), questions: [{ ...validQuestion(1), difficulty: null }] }).canSave).toBe(true);
    });
    it('invalid-order: a non-integer question order', () => {
        const draft = { ...fullyValidDraft(), questions: [{ ...validQuestion(1), order: 1.5 }] };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('invalid-order');
    });
    it('invalid-media-id: a non-finite uploadedFileId would break AuthoringQuestionInput.imageIds', () => {
        const draft = {
            ...fullyValidDraft(),
            questions: [{ ...validQuestion(1), imageRefs: ['i1'], body: `See ${imagePlaceholder('i1')}` }],
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 10,
                    uploadedFileId: Number.NaN,
                },
            ],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('invalid-media-id');
    });
    it('image-not-uploaded: a PASSAGE image that is still pending blocks Save', () => {
        const draft = {
            ...fullyValidDraft(),
            passages: [{ body: `Read this ${imagePlaceholder('i1')}`, imageRefs: ['i1'], questions: [] }],
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 10,
                    uploadedFileId: null,
                },
            ],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('image-not-uploaded');
    });
    it('a PASSAGE image promoted to a formula does not block Save', () => {
        const draft = {
            ...fullyValidDraft(),
            passages: [{ body: 'Read this', imageRefs: [], questions: [] }],
            questions: [{ ...validQuestion(1), body: `What is ${formulaPlaceholder('f1')}?` }],
            formulas: [{ id: 'f1', formulaSource: 'vision' as const, latex: 'x^2', display: false, fromImageId: 'i1' }],
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 10,
                    uploadedFileId: null,
                    promotedToFormulaId: 'f1',
                },
            ],
        };
        expect(buildDraftValidity(draft)).toEqual({ canSave: true, blocking: [] });
    });
    it('an uploaded PASSAGE image does not block Save', () => {
        const draft = {
            ...fullyValidDraft(),
            passages: [{ body: `Read this ${imagePlaceholder('i1')}`, imageRefs: ['i1'], questions: [] }],
            images: [
                {
                    id: 'i1',
                    relationshipId: 'rId1',
                    partName: 'word/media/image1.png',
                    contentType: 'image/png',
                    byteSize: 10,
                    uploadedFileId: 42,
                },
            ],
        };
        expect(buildDraftValidity(draft)).toEqual({ canSave: true, blocking: [] });
    });
    it('a PASSAGE imageRefs entry missing from the registry blocks Save', () => {
        const draft = {
            ...fullyValidDraft(),
            passages: [{ body: `Read this ${imagePlaceholder('ghost')}`, imageRefs: ['ghost'], questions: [] }],
            images: [],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toContain('unknown-image-reference');
    });
    it('collects multiple distinct blocking issues at once', () => {
        const draft: DocxImportDraft = {
            ...fullyValidDraft(),
            title: '',
            durationSeconds: -1,
            questions: [],
            passages: [],
        };
        const validity = buildDraftValidity(draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((b) => b.code)).toEqual(expect.arrayContaining(['missing-title', 'missing-duration', 'no-questions']));
    });
});
function draftImage(id: string, overrides: Partial<DraftImage> = {}): DraftImage {
    return {
        id,
        relationshipId: `rId-${id}`,
        partName: `word/media/${id}.png`,
        contentType: 'image/png',
        byteSize: 10,
        uploadedFileId: null,
        ...overrides,
    };
}
function consistentDraft(): DocxImportDraft {
    return {
        ...fullyValidDraft(),
        questions: [
            {
                ...validQuestion(1),
                body: `What is ${formulaPlaceholder('f1')}? ${imagePlaceholder('i1')}`,
                imageRefs: ['i1'],
            },
        ],
        formulas: [{ id: 'f1', formulaSource: 'omml', latex: 'x^2', display: false, ommlXml: '<m:oMath/>' }],
        images: [draftImage('i1', { uploadedFileId: 42 })],
    };
}
function integrityCodes(draft: DocxImportDraft): string[] {
    return checkDraftIntegrity(draft).map((issue) => issue.code);
}
describe('checkDraftIntegrity', () => {
    it('a consistent draft has no integrity issues and stays save-valid', () => {
        expect(checkDraftIntegrity(consistentDraft())).toEqual([]);
        expect(buildDraftValidity(consistentDraft())).toEqual({ canSave: true, blocking: [] });
    });
    it('duplicate-formula-id: two registry entries share an id (the last would silently win)', () => {
        const draft = {
            ...consistentDraft(),
            formulas: [
                { id: 'f1', formulaSource: 'omml' as const, latex: 'x^2', display: false, ommlXml: '<m:oMath/>' },
                { id: 'f1', formulaSource: 'omml' as const, latex: 'y^2', display: false, ommlXml: '<m:oMath/>' },
            ],
        };
        expect(integrityCodes(draft)).toContain('duplicate-formula-id');
        expect(buildDraftValidity(draft).canSave).toBe(false);
    });
    it('duplicate-image-id: two registry entries share an id', () => {
        const draft = {
            ...consistentDraft(),
            images: [draftImage('i1', { uploadedFileId: 42 }), draftImage('i1', { uploadedFileId: 43 })],
        };
        expect(integrityCodes(draft)).toContain('duplicate-image-id');
    });
    it('unknown-formula-reference: an anchor names a formula that is not in the registry', () => {
        const draft = {
            ...consistentDraft(),
            questions: [{ ...validQuestion(1), body: `See ${formulaPlaceholder('ghost')}` }],
            formulas: [],
            images: [],
        };
        expect(integrityCodes(draft)).toContain('unknown-formula-reference');
        expect(buildDraftValidity(draft).canSave).toBe(false);
    });
    it('unknown-image-reference: an anchor names an image that is not in the registry', () => {
        const draft = {
            ...consistentDraft(),
            questions: [{ ...validQuestion(1), body: `See ${imagePlaceholder('ghost')}`, imageRefs: ['ghost'] }],
            formulas: [],
            images: [],
        };
        expect(integrityCodes(draft)).toContain('unknown-image-reference');
    });
    it('unknown-image-reference: an option imageRef names an image that is not in the registry', () => {
        const draft: DocxImportDraft = {
            ...consistentDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    imageRefs: [],
                    options: [
                        { text: '', isCorrect: true, imageRef: 'ghost' },
                        { text: 'plain', isCorrect: false },
                    ],
                },
            ],
            images: [],
        };
        const issue = checkDraftIntegrity(draft).find((candidate) => candidate.code === 'unknown-image-reference');
        expect(issue?.questionOrder).toBe(1);
        expect(issue?.location).toEqual({
            ownerKind: 'question',
            questionIndex: 0,
            field: 'option',
            optionIndex: 0,
            imageId: 'ghost',
        });
    });
    it('duplicate-image-anchor: an option imageRef plus a text anchor for the same id counts twice', () => {
        const draft: DocxImportDraft = {
            ...consistentDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    body: `See ${imagePlaceholder('i1')}`,
                    imageRefs: ['i1'],
                    options: [
                        { text: '', isCorrect: true, imageRef: 'i1' },
                        { text: 'plain', isCorrect: false },
                    ],
                },
            ],
            images: [draftImage('i1', { uploadedFileId: 42 })],
        };
        expect(integrityCodes(draft)).toContain('duplicate-image-anchor');
    });
    it('orphan-formula: a registry entry nothing anchors', () => {
        const draft = {
            ...consistentDraft(),
            formulas: [
                { id: 'f1', formulaSource: 'omml' as const, latex: 'x^2', display: false, ommlXml: '<m:oMath/>' },
                { id: 'f2', formulaSource: 'omml' as const, latex: 'y^2', display: false, ommlXml: '<m:oMath/>' },
            ],
        };
        expect(integrityCodes(draft)).toContain('orphan-formula');
    });
    it('orphan-image: an un-anchored image would be uploaded and never shown', () => {
        const draft = {
            ...consistentDraft(),
            images: [draftImage('i1', { uploadedFileId: 42 }), draftImage('i2', { uploadedFileId: 43 })],
        };
        expect(integrityCodes(draft)).toContain('orphan-image');
    });
    it('a promoted image is anchored zero times BY DESIGN and is not an orphan', () => {
        const draft = {
            ...consistentDraft(),
            formulas: [
                { id: 'f1', formulaSource: 'omml' as const, latex: 'x^2', display: false, ommlXml: '<m:oMath/>' },
                { id: 'f2', formulaSource: 'vision' as const, latex: 'y^2', display: false, fromImageId: 'i2' },
            ],
            questions: [
                {
                    ...validQuestion(1),
                    body: `What is ${formulaPlaceholder('f1')}? ${imagePlaceholder('i1')} ${formulaPlaceholder('f2')}`,
                    imageRefs: ['i1'],
                },
            ],
            images: [draftImage('i1', { uploadedFileId: 42 }), draftImage('i2', { promotedToFormulaId: 'f2' })],
        };
        expect(checkDraftIntegrity(draft)).toEqual([]);
    });
    it('duplicate-formula-anchor / duplicate-image-anchor: one registry entry anchored twice', () => {
        const draft = {
            ...consistentDraft(),
            questions: [
                {
                    ...validQuestion(1),
                    body: `${formulaPlaceholder('f1')} ${formulaPlaceholder('f1')} ${imagePlaceholder('i1')}`,
                    explanation: `${imagePlaceholder('i1')}`,
                    imageRefs: ['i1', 'i1'],
                },
            ],
        };
        expect(integrityCodes(draft)).toEqual(expect.arrayContaining(['duplicate-formula-anchor', 'duplicate-image-anchor']));
    });
    it('image-refs-mismatch: an anchored image is missing from the owning block imageRefs', () => {
        const draft = { ...consistentDraft(), questions: [{ ...consistentDraft().questions[0], imageRefs: [] }] };
        expect(integrityCodes(draft)).toContain('image-refs-mismatch');
    });
    it('image-refs-mismatch: imageRefs lists an image with no anchor in the same block', () => {
        const draft = {
            ...consistentDraft(),
            passages: [{ body: 'Passage body', imageRefs: ['i2'], questions: [] }],
            images: [draftImage('i1', { uploadedFileId: 42 }), draftImage('i2', { uploadedFileId: 43 })],
        };
        expect(integrityCodes(draft)).toContain('image-refs-mismatch');
    });
    it('image-refs-mismatch: an anchor in an OPTION text with no matching imageRefs entry', () => {
        const draft = {
            ...consistentDraft(),
            questions: [
                {
                    ...consistentDraft().questions[0],
                    options: [
                        { text: `see ${imagePlaceholder('i2')}`, isCorrect: false },
                        { text: '2', isCorrect: true },
                    ],
                },
            ],
            images: [draftImage('i1', { uploadedFileId: 42 }), draftImage('i2', { uploadedFileId: 43 })],
        };
        expect(integrityCodes(draft)).toContain('image-refs-mismatch');
    });
    it('broken-image-promotion: a formula names a source image that does not point back', () => {
        const draft = {
            ...consistentDraft(),
            formulas: [{ id: 'f1', formulaSource: 'vision' as const, latex: 'x^2', display: false, fromImageId: 'i1' }],
            images: [draftImage('i1', { uploadedFileId: 42 })],
        };
        expect(integrityCodes(draft)).toContain('broken-image-promotion');
    });
    it('broken-image-promotion: an image names a formula that does not point back', () => {
        const draft = {
            ...consistentDraft(),
            images: [draftImage('i1', { uploadedFileId: null, promotedToFormulaId: 'f1' })],
        };
        expect(integrityCodes(draft)).toContain('broken-image-promotion');
    });
    it('invalid-formula-state: LaTeX with no formulaSource', () => {
        const draft = {
            ...consistentDraft(),
            formulas: [{ id: 'f1', formulaSource: null, latex: 'x^2', display: false }],
        };
        expect(integrityCodes(draft)).toContain('invalid-formula-state');
    });
    it('invalid-formula-state: a resolved formulaSource with whitespace-only LaTeX', () => {
        const draft = {
            ...consistentDraft(),
            formulas: [{ id: 'f1', formulaSource: 'omml' as const, latex: '   ', display: false, ommlXml: '<m:oMath/>' }],
        };
        expect(integrityCodes(draft)).toContain('invalid-formula-state');
    });
    it("invalid-formula-state: 'vision' without fromImageId", () => {
        const draft = {
            ...consistentDraft(),
            formulas: [{ id: 'f1', formulaSource: 'vision' as const, latex: 'x^2', display: false }],
        };
        expect(integrityCodes(draft)).toContain('invalid-formula-state');
    });
    it("invalid-formula-state: 'omml' without ommlXml", () => {
        const draft = {
            ...consistentDraft(),
            formulas: [{ id: 'f1', formulaSource: 'omml' as const, latex: 'x^2', display: false }],
        };
        expect(integrityCodes(draft)).toContain('invalid-formula-state');
    });
    it('invalid-image-state: an image both uploaded and promoted', () => {
        const draft = {
            ...consistentDraft(),
            formulas: [
                { id: 'f1', formulaSource: 'omml' as const, latex: 'x^2', display: false, ommlXml: '<m:oMath/>' },
                { id: 'f2', formulaSource: 'vision' as const, latex: 'y^2', display: false, fromImageId: 'i1' },
            ],
            questions: [
                {
                    ...consistentDraft().questions[0],
                    body: `${formulaPlaceholder('f1')} ${formulaPlaceholder('f2')} ${imagePlaceholder('i1')}`,
                },
            ],
            images: [draftImage('i1', { uploadedFileId: 42, promotedToFormulaId: 'f2' })],
        };
        expect(integrityCodes(draft)).toContain('invalid-image-state');
    });
    it("invalid-knowledge-point: 'unmatched' with a non-null documentId", () => {
        const draft = {
            ...consistentDraft(),
            questions: [
                {
                    ...consistentDraft().questions[0],
                    knowledgePoints: [{ name: 'Fractions', kpMatch: 'unmatched' as const, documentId: 'kp1' }],
                },
            ],
        };
        const issue = checkDraftIntegrity(draft).find((candidate) => candidate.code === 'invalid-knowledge-point');
        expect(issue).toBeDefined();
        expect(issue?.questionOrder).toBe(1);
    });
    it("invalid-knowledge-point: 'unmatched' with a whitespace documentId", () => {
        const draft = {
            ...consistentDraft(),
            questions: [
                {
                    ...consistentDraft().questions[0],
                    knowledgePoints: [{ name: 'Fractions', kpMatch: 'unmatched' as const, documentId: '  ' }],
                },
            ],
        };
        expect(integrityCodes(draft)).toContain('invalid-knowledge-point');
    });
    it("invalid-knowledge-point: 'exact' with a null documentId (silently dropped at Save)", () => {
        const draft = {
            ...consistentDraft(),
            questions: [
                {
                    ...consistentDraft().questions[0],
                    knowledgePoints: [{ name: 'Fractions', kpMatch: 'exact' as const, documentId: null }],
                },
            ],
        };
        expect(integrityCodes(draft)).toContain('invalid-knowledge-point');
    });
    it('invalid-image-state: a promoted image that still carries its anchor', () => {
        const base = consistentDraft();
        const draft: DocxImportDraft = {
            ...base,
            questions: [{ ...base.questions[0], body: `See ${imagePlaceholder('i1')}`, imageRefs: ['i1'] }],
            formulas: [{ id: 'f2', formulaSource: 'vision', latex: 'x^2', display: false, fromImageId: 'i1' }],
            images: [draftImage('i1', { uploadedFileId: null, promotedToFormulaId: 'f2' })],
        };
        const issue = checkDraftIntegrity(draft).find((candidate) => candidate.code === 'invalid-image-state');
        expect(issue).toBeDefined();
        expect(issue?.location).toEqual({ imageId: 'i1', formulaId: 'f2' });
        expect(buildDraftValidity(draft).canSave).toBe(false);
    });
    it('invalid-formula-state: an origin that is missing, doubled, or contradicts formulaSource', () => {
        const base = consistentDraft();
        const originless: DraftFormula = { id: 'f1', formulaSource: null, latex: '', display: false };
        const doubled: DraftFormula = {
            id: 'f1',
            formulaSource: 'omml',
            latex: 'x',
            display: false,
            ommlXml: '<m:oMath/>',
            fromImageId: 'i1',
        };
        const mismatched: DraftFormula = {
            id: 'f1',
            formulaSource: 'vision',
            latex: 'x',
            display: false,
            ommlXml: '<m:oMath/>',
        };
        for (const formula of [originless, doubled, mismatched]) {
            expect(integrityCodes({ ...base, formulas: [formula] })).toContain('invalid-formula-state');
        }
    });
    it('invalid-formula-state: a resolved formula that still carries a transcription error', () => {
        const base = consistentDraft();
        const formula: DraftFormula = {
            id: 'f1',
            formulaSource: 'omml',
            latex: 'x^2',
            display: false,
            ommlXml: '<m:oMath/>',
            error: 'timed out',
        };
        expect(integrityCodes({ ...base, formulas: [formula] })).toContain('invalid-formula-state');
    });
    it('invalid-formula-state: LaTeX containing a math delimiter', () => {
        const base = consistentDraft();
        for (const latex of ['x^2\\) and \\(y', 'a\\]b', '\\(x\\)', 'z\\[w']) {
            const draft: DocxImportDraft = {
                ...base,
                formulas: [{ id: 'f1', formulaSource: 'omml', latex, display: false, ommlXml: '<m:oMath/>' }],
            };
            expect(integrityCodes(draft)).toContain('invalid-formula-state');
        }
    });
});
