import { DocxImportDraft, DocxParseReport, DraftBlockingIssue, DraftFormula, DraftImage, DraftIssueLocation, DraftPassage, DraftQuestion, DraftValidity, FORMULA_PLACEHOLDER_PATTERN, IMAGE_PLACEHOLDER_PATTERN, } from './types';
function freshPattern(pattern: RegExp): RegExp {
    return new RegExp(pattern.source, pattern.flags);
}
export interface DraftTextEntry {
    ownerKind: 'passage' | 'question';
    questionOrder?: number;
    field: 'body' | 'explanation' | 'option';
    optionIndex?: number;
    text: string;
}
export interface DraftTextOwner {
    kind: 'passage' | 'question';
    questionOrder?: number;
    passageIndex?: number;
    questionIndex?: number;
    imageRefs: readonly string[];
    texts: readonly DraftTextEntry[];
}
function isQuestion(owner: DraftPassage | DraftQuestion): owner is DraftQuestion {
    return Array.isArray((owner as DraftQuestion).options);
}
function textOf(value: string): string {
    return typeof value === 'string' ? value : '';
}
export function draftTextsOf(owner: DraftPassage | DraftQuestion): DraftTextEntry[] {
    if (!isQuestion(owner)) {
        return [{ ownerKind: 'passage', field: 'body', text: textOf(owner.body) }];
    }
    const questionOrder = owner.order;
    const entries: DraftTextEntry[] = [
        { ownerKind: 'question', questionOrder, field: 'body', text: textOf(owner.body) },
        { ownerKind: 'question', questionOrder, field: 'explanation', text: textOf(owner.explanation) },
    ];
    owner.options.forEach((option, optionIndex) => {
        entries.push({ ownerKind: 'question', questionOrder, field: 'option', optionIndex, text: textOf(option.text) });
    });
    return entries;
}
export function draftTextOwners(draft: Pick<DocxImportDraft, 'passages' | 'questions'>): DraftTextOwner[] {
    const owners: DraftTextOwner[] = [];
    const addQuestion = (question: DraftQuestion, questionIndex: number, passageIndex?: number): void => {
        const owner: DraftTextOwner = {
            kind: 'question',
            questionOrder: question.order,
            questionIndex,
            imageRefs: Array.isArray(question.imageRefs) ? question.imageRefs : [],
            texts: draftTextsOf(question),
        };
        if (passageIndex !== undefined) {
            owner.passageIndex = passageIndex;
        }
        owners.push(owner);
    };
    draft.passages.forEach((passage, passageIndex) => {
        owners.push({
            kind: 'passage',
            passageIndex,
            imageRefs: Array.isArray(passage.imageRefs) ? passage.imageRefs : [],
            texts: draftTextsOf(passage),
        });
        passage.questions.forEach((question, questionIndex) => addQuestion(question, questionIndex, passageIndex));
    });
    draft.questions.forEach((question, questionIndex) => addQuestion(question, questionIndex));
    return owners;
}
function collectLocatedQuestions(draft: Omit<DocxImportDraft, 'report'>): {
    question: DraftQuestion;
    location: DraftIssueLocation;
}[] {
    const located: {
        question: DraftQuestion;
        location: DraftIssueLocation;
    }[] = [];
    draft.passages.forEach((passage, passageIndex) => {
        passage.questions.forEach((question, questionIndex) => {
            located.push({ question, location: { ownerKind: 'question', passageIndex, questionIndex } });
        });
    });
    draft.questions.forEach((question, questionIndex) => {
        located.push({ question, location: { ownerKind: 'question', questionIndex } });
    });
    return located;
}
export function mapDraftTexts<T>(draft: Pick<DocxImportDraft, 'passages' | 'questions'>, fn: (entry: DraftTextEntry) => T): T[] {
    const results: T[] = [];
    for (const owner of draftTextOwners(draft)) {
        for (const entry of owner.texts) {
            results.push(fn(entry));
        }
    }
    return results;
}
export function isResolvedFormula(formula: DraftFormula | undefined): boolean {
    if (formula === undefined) {
        return false;
    }
    const hasLatex = typeof formula.latex === 'string' && formula.latex.trim() !== '';
    return hasLatex && (formula.formulaSource === 'omml' || formula.formulaSource === 'vision');
}
const MATH_DELIMITER_PATTERN = /\\[()[\]]/;
const COMBINED_PLACEHOLDER_PATTERN = new RegExp(`${FORMULA_PLACEHOLDER_PATTERN.source}|${IMAGE_PLACEHOLDER_PATTERN.source}`, 'g');
export function renderDraftText(text: string, formulas: readonly DraftFormula[]): string {
    const formulaById = new Map(formulas.map((formula) => [formula.id, formula]));
    return text.replace(freshPattern(COMBINED_PLACEHOLDER_PATTERN), (match, formulaId?: string, imageId?: string) => {
        if (imageId !== undefined) {
            return '';
        }
        const formula = formulaById.get(formulaId!);
        if (!isResolvedFormula(formula)) {
            return match;
        }
        return formula!.display ? `\\[${formula!.latex}\\]` : `\\(${formula!.latex}\\)`;
    });
}
export function buildParseReport(draft: Omit<DocxImportDraft, 'report'>): DocxParseReport {
    const allQuestions = collectAllQuestions(draft);
    let omml = 0;
    let vision = 0;
    let unresolved = 0;
    for (const formula of draft.formulas) {
        if (!isResolvedFormula(formula)) {
            unresolved += 1;
        }
        else if (formula.formulaSource === 'omml') {
            omml += 1;
        }
        else {
            vision += 1;
        }
    }
    let uploaded = 0;
    let promotedToFormula = 0;
    for (const image of draft.images) {
        if (image.uploadedFileId !== null) {
            uploaded += 1;
        }
        if (image.promotedToFormulaId) {
            promotedToFormula += 1;
        }
    }
    let exact = 0;
    let fuzzy = 0;
    let unmatched = 0;
    let knowledgePointTotal = 0;
    for (const question of allQuestions) {
        for (const kp of question.knowledgePoints) {
            knowledgePointTotal += 1;
            if (kp.kpMatch === 'exact') {
                exact += 1;
            }
            else if (kp.kpMatch === 'fuzzy') {
                fuzzy += 1;
            }
            else {
                unmatched += 1;
            }
        }
    }
    const questionsWithoutCorrectAnswer = allQuestions.filter((question) => !question.options.some((option) => option.isCorrect)).length;
    return {
        passages: draft.passages.length,
        questions: allQuestions.length,
        formulas: { total: draft.formulas.length, omml, vision, unresolved },
        images: { total: draft.images.length, uploaded, promotedToFormula },
        knowledgePoints: { total: knowledgePointTotal, exact, fuzzy, unmatched },
        questionsWithoutCorrectAnswer,
    };
}
export function withRecomputedReport(draft: DocxImportDraft): DocxImportDraft {
    return { ...draft, report: buildParseReport(draft) };
}
function collectAllQuestions(draft: Omit<DocxImportDraft, 'report'>): DraftQuestion[] {
    const passageQuestions = draft.passages.flatMap((passage) => passage.questions);
    return [...passageQuestions, ...draft.questions];
}
export function checkDraftIntegrity(draft: Omit<DocxImportDraft, 'report'>): DraftBlockingIssue[] {
    const issues: DraftBlockingIssue[] = [];
    const formulaById = new Map<string, DraftFormula>();
    for (const formula of draft.formulas) {
        if (formulaById.has(formula.id)) {
            issues.push({
                code: 'duplicate-formula-id',
                message: `More than one formula uses the id ${JSON.stringify(formula.id)}.`,
                location: { formulaId: formula.id },
            });
            continue;
        }
        formulaById.set(formula.id, formula);
    }
    const imageById = new Map<string, DraftImage>();
    for (const image of draft.images) {
        if (imageById.has(image.id)) {
            issues.push({
                code: 'duplicate-image-id',
                message: `More than one image uses the id ${JSON.stringify(image.id)}.`,
                location: { imageId: image.id },
            });
            continue;
        }
        imageById.set(image.id, image);
    }
    const formulaAnchors = new Map<string, number>();
    const imageAnchors = new Map<string, number>();
    for (const owner of draftTextOwners(draft)) {
        const anchoredHere: string[] = [];
        for (const entry of owner.texts) {
            for (const id of matchPlaceholderIds(entry.text, FORMULA_PLACEHOLDER_PATTERN)) {
                formulaAnchors.set(id, (formulaAnchors.get(id) || 0) + 1);
                if (!formulaById.has(id)) {
                    issues.push({
                        code: 'unknown-formula-reference',
                        message: `A formula placeholder refers to the unknown formula id ${JSON.stringify(id)}.`,
                        questionOrder: owner.questionOrder,
                        location: { ...locationOf(owner, entry), formulaId: id },
                    });
                }
            }
            for (const id of matchPlaceholderIds(entry.text, IMAGE_PLACEHOLDER_PATTERN)) {
                imageAnchors.set(id, (imageAnchors.get(id) || 0) + 1);
                anchoredHere.push(id);
                if (!imageById.has(id)) {
                    issues.push({
                        code: 'unknown-image-reference',
                        message: `An image anchor refers to the unknown image id ${JSON.stringify(id)}.`,
                        questionOrder: owner.questionOrder,
                        location: { ...locationOf(owner, entry), imageId: id },
                    });
                }
            }
        }
        for (const id of owner.imageRefs) {
            if (!imageById.has(id)) {
                issues.push({
                    code: 'unknown-image-reference',
                    message: `imageRefs lists the unknown image id ${JSON.stringify(id)}.`,
                    questionOrder: owner.questionOrder,
                    location: { ...locationOf(owner), imageId: id },
                });
            }
        }
        if (!sameIds(owner.imageRefs, anchoredHere)) {
            issues.push({
                code: 'image-refs-mismatch',
                message: `imageRefs [${owner.imageRefs.join(', ')}] does not match the image anchors [${anchoredHere.join(', ')}] in the same block's text.`,
                questionOrder: owner.questionOrder,
                location: locationOf(owner),
            });
        }
    }
    for (const { question, location } of collectLocatedQuestions(draft)) {
        question.options.forEach((option, optionIndex) => {
            if (typeof option.imageRef !== 'string' || option.imageRef === '') {
                return;
            }
            imageAnchors.set(option.imageRef, (imageAnchors.get(option.imageRef) || 0) + 1);
            if (!imageById.has(option.imageRef)) {
                issues.push({
                    code: 'unknown-image-reference',
                    message: `Option image reference names the unknown image id ${JSON.stringify(option.imageRef)}.`,
                    questionOrder: question.order,
                    location: { ...location, field: 'option', optionIndex, imageId: option.imageRef },
                });
            }
        });
    }
    for (const formula of formulaById.values()) {
        const anchors = formulaAnchors.get(formula.id) || 0;
        if (anchors === 0) {
            issues.push({
                code: 'orphan-formula',
                message: `Formula ${JSON.stringify(formula.id)} is not anchored in any text; its LaTeX would never be rendered.`,
                location: { formulaId: formula.id },
            });
        }
        else if (anchors > 1) {
            issues.push({
                code: 'duplicate-formula-anchor',
                message: `Formula ${JSON.stringify(formula.id)} is anchored ${anchors} times; each occurrence must have its own registry entry.`,
                location: { formulaId: formula.id },
            });
        }
    }
    for (const image of imageById.values()) {
        const anchors = imageAnchors.get(image.id) || 0;
        if (image.promotedToFormulaId) {
            if (anchors > 0) {
                issues.push({
                    code: 'invalid-image-state',
                    message: `Image ${JSON.stringify(image.id)} was promoted to a formula but is still anchored ${anchors} time(s); the anchor must be replaced by the formula's placeholder.`,
                    location: { imageId: image.id, formulaId: image.promotedToFormulaId },
                });
            }
            continue;
        }
        if (anchors === 0) {
            issues.push({
                code: 'orphan-image',
                message: `Image ${JSON.stringify(image.id)} is not anchored in any text; it would be uploaded and never shown.`,
                location: { imageId: image.id },
            });
        }
        else if (anchors > 1) {
            issues.push({
                code: 'duplicate-image-anchor',
                message: `Image ${JSON.stringify(image.id)} is anchored ${anchors} times; each occurrence must have its own registry entry.`,
                location: { imageId: image.id },
            });
        }
    }
    issues.push(...checkPromotionLinks(formulaById, imageById));
    issues.push(...checkProvenance(formulaById, imageById, collectLocatedQuestions(draft)));
    return issues;
}
function checkPromotionLinks(formulaById: ReadonlyMap<string, DraftFormula>, imageById: ReadonlyMap<string, DraftImage>): DraftBlockingIssue[] {
    const issues: DraftBlockingIssue[] = [];
    for (const formula of formulaById.values()) {
        if (!formula.fromImageId) {
            continue;
        }
        const image = imageById.get(formula.fromImageId);
        if (image === undefined || image.promotedToFormulaId !== formula.id) {
            issues.push({
                code: 'broken-image-promotion',
                message: `Formula ${JSON.stringify(formula.id)} claims to come from image ${JSON.stringify(formula.fromImageId)}, which does not point back at it.`,
                location: { formulaId: formula.id, imageId: formula.fromImageId },
            });
        }
    }
    for (const image of imageById.values()) {
        if (!image.promotedToFormulaId) {
            continue;
        }
        const formula = formulaById.get(image.promotedToFormulaId);
        if (formula === undefined || formula.fromImageId !== image.id) {
            issues.push({
                code: 'broken-image-promotion',
                message: `Image ${JSON.stringify(image.id)} claims to be promoted to formula ${JSON.stringify(image.promotedToFormulaId)}, which does not point back at it.`,
                location: { imageId: image.id, formulaId: image.promotedToFormulaId },
            });
        }
    }
    return issues;
}
function checkProvenance(formulaById: ReadonlyMap<string, DraftFormula>, imageById: ReadonlyMap<string, DraftImage>, located: readonly {
    question: DraftQuestion;
    location: DraftIssueLocation;
}[]): DraftBlockingIssue[] {
    const issues: DraftBlockingIssue[] = [];
    for (const formula of formulaById.values()) {
        const hasLatex = typeof formula.latex === 'string' && formula.latex.trim() !== '';
        const hasSource = formula.formulaSource === 'omml' || formula.formulaSource === 'vision';
        if (hasLatex !== hasSource) {
            issues.push({
                code: 'invalid-formula-state',
                message: hasLatex
                    ? `Formula ${JSON.stringify(formula.id)} has LaTeX but no formulaSource.`
                    : `Formula ${JSON.stringify(formula.id)} declares formulaSource ${JSON.stringify(formula.formulaSource)} but has no LaTeX.`,
                location: { formulaId: formula.id },
            });
        }
        if (typeof formula.latex === 'string' && MATH_DELIMITER_PATTERN.test(formula.latex)) {
            issues.push({
                code: 'invalid-formula-state',
                message: `Formula ${JSON.stringify(formula.id)} contains a math delimiter in its LaTeX; the LaTeX must be delimiter-free.`,
                location: { formulaId: formula.id },
            });
        }
        const hasOmml = typeof formula.ommlXml === 'string' && formula.ommlXml !== '';
        const hasImage = typeof formula.fromImageId === 'string' && formula.fromImageId !== '';
        if (hasOmml === hasImage) {
            issues.push({
                code: 'invalid-formula-state',
                message: hasOmml
                    ? `Formula ${JSON.stringify(formula.id)} carries both ommlXml and fromImageId; it must have exactly one origin.`
                    : `Formula ${JSON.stringify(formula.id)} has neither ommlXml nor fromImageId, so it has no origin to transcribe from.`,
                location: { formulaId: formula.id },
            });
        }
        else if (hasSource && (formula.formulaSource === 'omml') !== hasOmml) {
            issues.push({
                code: 'invalid-formula-state',
                message: `Formula ${JSON.stringify(formula.id)} declares formulaSource ${JSON.stringify(formula.formulaSource)}, which does not match its ${hasOmml ? 'OMML' : 'image'} origin.`,
                location: { formulaId: formula.id },
            });
        }
        if (typeof formula.error === 'string' && formula.error !== '' && hasLatex) {
            issues.push({
                code: 'invalid-formula-state',
                message: `Formula ${JSON.stringify(formula.id)} has LaTeX but still carries a transcription error.`,
                location: { formulaId: formula.id },
            });
        }
    }
    for (const image of imageById.values()) {
        if (image.uploadedFileId !== null && image.uploadedFileId !== undefined && image.promotedToFormulaId) {
            issues.push({
                code: 'invalid-image-state',
                message: `Image ${JSON.stringify(image.id)} is both uploaded and promoted to a formula; it must be at most one of the two.`,
                location: { imageId: image.id, formulaId: image.promotedToFormulaId },
            });
        }
    }
    for (const entry of located) {
        entry.question.knowledgePoints.forEach((kp, knowledgePointIndex) => {
            const hasDocumentId = typeof kp.documentId === 'string' && kp.documentId.trim() !== '';
            const violates = kp.kpMatch === 'unmatched' ? kp.documentId !== null : !hasDocumentId;
            if (violates) {
                issues.push({
                    code: 'invalid-knowledge-point',
                    message: `Knowledge point ${JSON.stringify(kp.name)} is ${JSON.stringify(kp.kpMatch)} but ${hasDocumentId ? 'still carries' : 'carries no'} documentId.`,
                    questionOrder: entry.question.order,
                    location: { ...entry.location, knowledgePointIndex },
                });
            }
        });
    }
    return issues;
}
function sameIds(left: readonly string[], right: readonly string[]): boolean {
    if (left.length !== right.length) {
        return false;
    }
    const sortedLeft = left.slice().sort();
    const sortedRight = right.slice().sort();
    return sortedLeft.every((id, index) => id === sortedRight[index]);
}
export function buildDraftValidity(draft: DocxImportDraft): DraftValidity {
    const blocking: DraftBlockingIssue[] = [];
    if (draft.title.trim() === '') {
        blocking.push({ code: 'missing-title', message: 'The test is missing a title.', location: { field: 'title' } });
    }
    if (!Number.isInteger(draft.durationSeconds)) {
        blocking.push({
            code: 'invalid-duration',
            message: 'The duration must be a whole number of seconds.',
            location: { field: 'duration' },
        });
    }
    else if (draft.durationSeconds <= 0) {
        blocking.push({
            code: 'missing-duration',
            message: 'The test is missing a valid duration.',
            location: { field: 'duration' },
        });
    }
    const located = collectLocatedQuestions(draft);
    if (located.length === 0) {
        blocking.push({ code: 'no-questions', message: 'The document has no questions.' });
    }
    for (const entry of located) {
        blocking.push(...buildQuestionBlockingIssues(entry.question, entry.location, draft.formulas));
    }
    blocking.push(...buildOrderBlockingIssues(located));
    for (const formulaId of collectUnresolvedFormulaIdsInUse(draft)) {
        blocking.push({
            code: 'unresolved-formula',
            message: `Formula ${JSON.stringify(formulaId)} has not been transcribed yet.`,
            location: { formulaId },
        });
    }
    const imageById = new Map(draft.images.map((image) => [image.id, image]));
    for (const owner of draftTextOwners(draft)) {
        for (const imageId of owner.imageRefs) {
            const image = imageById.get(imageId);
            if (image === undefined) {
                continue;
            }
            if (image.promotedToFormulaId) {
                continue;
            }
            if (image.uploadedFileId === null || image.uploadedFileId === undefined) {
                blocking.push({
                    code: 'image-not-uploaded',
                    message: `The referenced image ${JSON.stringify(imageId)} has not been uploaded yet.`,
                    questionOrder: owner.questionOrder,
                    location: { ...locationOf(owner), imageId },
                });
            }
        }
    }
    for (const { question, location } of located) {
        question.options.forEach((option, optionIndex) => {
            if (typeof option.imageRef !== 'string' || option.imageRef === '') {
                return;
            }
            const image = imageById.get(option.imageRef);
            if (image === undefined || image.promotedToFormulaId) {
                return;
            }
            if (image.uploadedFileId === null || image.uploadedFileId === undefined) {
                blocking.push({
                    code: 'image-not-uploaded',
                    message: `The referenced image ${JSON.stringify(option.imageRef)} has not been uploaded yet.`,
                    questionOrder: question.order,
                    location: { ...location, field: 'option', optionIndex, imageId: option.imageRef },
                });
            }
        });
    }
    for (const image of draft.images) {
        if (image.uploadedFileId !== null && image.uploadedFileId !== undefined && !Number.isFinite(image.uploadedFileId)) {
            blocking.push({
                code: 'invalid-media-id',
                message: `Image ${JSON.stringify(image.id)} has a non-numeric uploaded file id.`,
                location: { imageId: image.id },
            });
        }
    }
    blocking.push(...checkDraftIntegrity(draft));
    return { canSave: blocking.length === 0, blocking };
}
function buildQuestionBlockingIssues(question: DraftQuestion, base: DraftIssueLocation, formulas: readonly DraftFormula[]): DraftBlockingIssue[] {
    const issues: DraftBlockingIssue[] = [];
    const questionOrder = question.order;
    if (!Number.isInteger(question.points) || question.points < 0) {
        issues.push({
            code: 'invalid-points',
            message: 'Points must be a whole number of 0 or more.',
            questionOrder,
            location: { ...base, field: 'points' },
        });
    }
    if (question.difficulty !== null &&
        question.difficulty !== undefined &&
        (!Number.isInteger(question.difficulty) || question.difficulty < 1 || question.difficulty > 5)) {
        issues.push({
            code: 'invalid-difficulty',
            message: 'Difficulty must be a whole number between 1 and 5.',
            questionOrder,
            location: { ...base, field: 'difficulty' },
        });
    }
    if (!Number.isInteger(question.order) || question.order < 1) {
        issues.push({
            code: 'invalid-order',
            message: 'The question order must be a whole number of 1 or more.',
            questionOrder,
            location: { ...base, field: 'order' },
        });
    }
    if (renderDraftText(question.body, formulas).trim() === '') {
        issues.push({
            code: 'question-without-body',
            message: 'The question has no body text.',
            questionOrder,
            location: { ...base, field: 'body' },
        });
    }
    if (question.options.length < 2) {
        issues.push({
            code: 'question-too-few-options',
            message: 'The question has fewer than two options.',
            questionOrder,
            location: { ...base },
        });
    }
    question.options.forEach((option, optionIndex) => {
        if (renderDraftText(option.text, formulas).trim() === '' &&
            !(typeof option.imageRef === 'string' && option.imageRef !== '')) {
            issues.push({
                code: 'empty-option-text',
                message: `Option ${optionIndex + 1} has no text.`,
                questionOrder,
                location: { ...base, field: 'option', optionIndex },
            });
        }
    });
    const correctCount = question.options.filter((option) => option.isCorrect).length;
    if (correctCount === 0) {
        issues.push({
            code: 'question-without-correct-answer',
            message: 'The question has no correct answer marked.',
            questionOrder,
            location: { ...base },
        });
    }
    if (question.questionType === 'single' && correctCount > 1) {
        issues.push({
            code: 'single-with-multiple-correct',
            message: 'A single-answer question has more than one correct option marked.',
            questionOrder,
            location: { ...base },
        });
    }
    return issues;
}
function buildOrderBlockingIssues(located: readonly {
    question: DraftQuestion;
    location: DraftIssueLocation;
}[]): DraftBlockingIssue[] {
    const duplicated = new Set<number>();
    const seen = new Set<number>();
    for (const entry of located) {
        if (!Number.isInteger(entry.question.order)) {
            continue;
        }
        if (seen.has(entry.question.order)) {
            duplicated.add(entry.question.order);
        }
        seen.add(entry.question.order);
    }
    return located
        .filter((entry) => duplicated.has(entry.question.order))
        .map((entry) => ({
        code: 'duplicate-question-order' as const,
        message: `More than one question has the order ${entry.question.order}.`,
        questionOrder: entry.question.order,
        location: { ...entry.location, field: 'order' as const },
    }));
}
function locationOf(owner: DraftTextOwner, entry?: DraftTextEntry): DraftIssueLocation {
    const location: DraftIssueLocation = { ownerKind: owner.kind };
    if (owner.passageIndex !== undefined) {
        location.passageIndex = owner.passageIndex;
    }
    if (owner.questionIndex !== undefined) {
        location.questionIndex = owner.questionIndex;
    }
    if (entry !== undefined) {
        location.field = entry.field;
        if (entry.optionIndex !== undefined) {
            location.optionIndex = entry.optionIndex;
        }
    }
    return location;
}
function collectUnresolvedFormulaIdsInUse(draft: DocxImportDraft): Set<string> {
    const formulaById = new Map(draft.formulas.map((formula) => [formula.id, formula]));
    const unresolvedIds = new Set<string>();
    mapDraftTexts(draft, (entry) => {
        for (const id of matchPlaceholderIds(entry.text, FORMULA_PLACEHOLDER_PATTERN)) {
            const formula = formulaById.get(id);
            if (formula && !isResolvedFormula(formula)) {
                unresolvedIds.add(id);
            }
        }
    });
    return unresolvedIds;
}
function matchPlaceholderIds(text: string, pattern: RegExp): string[] {
    const ids: string[] = [];
    const scanner = freshPattern(pattern);
    let match: RegExpExecArray | null;
    while ((match = scanner.exec(text)) !== null) {
        ids.push(match[1]);
    }
    return ids;
}
