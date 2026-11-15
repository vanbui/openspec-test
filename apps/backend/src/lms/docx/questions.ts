import { resolveAnswerMarking, scanOptionPrefix, stripOptionPrefix } from './answer-marking';
import { parseAttributes } from './attribute-grammar';
import { allocateOrder, warn, type BuildState } from './build-state';
import type { DocxParagraph } from './extract';
import { splitOptionSection } from './options';
import { assembleParagraph, joinBlocks, type AssembledParagraph } from './text-assembly';
import { imagePlaceholder, type DraftKnowledgePointRef, type DraftOption, type DraftQuestion } from './types';
const EXPLANATION_PATTERN = /^\s*explanation\s*[:：]\s*/i;
const KP_PATTERN = /^\s*kp\s*[:：]\s*/i;
const KP_SEPARATOR_PATTERN = /[;；]/;
type ParagraphRole = 'content' | 'explanation-start' | 'explanation-continuation' | 'knowledge-points';
function classifyRoles(paragraphs: readonly DocxParagraph[]): ParagraphRole[] {
    const roles: ParagraphRole[] = [];
    let inExplanation = false;
    for (const paragraph of paragraphs) {
        const text = paragraph.text;
        if (KP_PATTERN.test(text)) {
            roles.push('knowledge-points');
            inExplanation = false;
            continue;
        }
        if (EXPLANATION_PATTERN.test(text)) {
            roles.push('explanation-start');
            inExplanation = true;
            continue;
        }
        if (inExplanation) {
            if (scanOptionPrefix(paragraph).isOptionLine) {
                inExplanation = false;
                roles.push('content');
                continue;
            }
            roles.push('explanation-continuation');
            continue;
        }
        roles.push('content');
    }
    return roles;
}
export interface PendingQuestion {
    markerParagraph: DocxParagraph;
    attributes: string;
    orphan: boolean;
    target: DraftQuestion[];
    paragraphs: DocxParagraph[];
}
export function buildQuestion(state: BuildState, pending: PendingQuestion): DraftQuestion {
    const order = allocateOrder(state);
    if (pending.orphan) {
        warn(state, 'orphan-question-block', 'A 【PQUESTION】 block appeared before any 【PASSAGE】; it was imported as a standalone question.', pending.markerParagraph.index, order);
    }
    const attributes = parseAttributes(pending.attributes);
    for (const attributeWarning of attributes.warnings) {
        warn(state, attributeWarning.code, attributeWarning.message, pending.markerParagraph.index, order);
    }
    const roles = classifyRoles(pending.paragraphs);
    const assembled: AssembledParagraph[] = [];
    for (let index = 0; index < pending.paragraphs.length; index++) {
        assembled.push(roles[index] === 'knowledge-points' ? { text: '', imageIds: [] } : assembleParagraph(state, pending.paragraphs[index]));
    }
    const contentIndexes: number[] = [];
    for (let index = 0; index < roles.length; index++) {
        if (roles[index] === 'content') {
            contentIndexes.push(index);
        }
    }
    const contentParagraphs = contentIndexes.map((index) => pending.paragraphs[index]);
    const section = splitOptionSection(state, contentParagraphs, order, pending.markerParagraph.index);
    const options: DraftOption[] = [];
    const optionParagraphs: DocxParagraph[] = [];
    const claimedByOption = new Set<string>();
    for (const group of section.optionGroups) {
        const firstParagraph = contentParagraphs[group[0]];
        optionParagraphs.push(firstParagraph);
        const pieces = [stripOptionPrefix(firstParagraph, assembled[contentIndexes[group[0]]].text)];
        for (let member = 1; member < group.length; member++) {
            pieces.push(assembled[contentIndexes[group[member]]].text);
        }
        let text = pieces
            .map((piece) => piece.trim())
            .filter((piece) => piece !== '')
            .join('\n');
        const groupImageIds = group.flatMap((member) => assembled[contentIndexes[member]].imageIds);
        if (groupImageIds.length >= 1) {
            const imageRef = groupImageIds[0];
            text = text.replace(imagePlaceholder(imageRef), '').trim();
            claimedByOption.add(imageRef);
            if (groupImageIds.length >= 2) {
                warn(state, 'option-multiple-images', 'An option has more than one image; the first was attached to the option and the rest were left on the question.', firstParagraph.index, order);
            }
            options.push({ text, isCorrect: false, imageRef });
        }
        else {
            if (text === '') {
                warn(state, 'empty-option-text', 'An option has no text once its marker and enumerator were removed; it was kept so it can be fixed on review.', firstParagraph.index, order);
            }
            options.push({ text, isCorrect: false });
        }
    }
    if (options.length < 2) {
        warn(state, 'question-too-few-options', `The question has ${options.length} option(s); at least two are required.`, pending.markerParagraph.index, order);
    }
    const answer = resolveAnswerMarking(optionParagraphs);
    for (const correctIndex of answer.correctOptionIndexes) {
        options[correctIndex] = { ...options[correctIndex], isCorrect: true };
    }
    for (const answerWarning of answer.warnings) {
        warn(state, answerWarning.code, answerWarning.message, undefined, order);
    }
    const correctCount = answer.correctOptionIndexes.length;
    let questionType: 'single' | 'multiple' = attributes.declaredType !== null ? attributes.declaredType : correctCount > 1 ? 'multiple' : 'single';
    if (attributes.declaredType === 'single' && correctCount > 1) {
        questionType = 'multiple';
        warn(state, 'single-with-multiple-correct', 'The question is declared single-answer but more than one option is marked correct; it was imported as multiple-answer.', pending.markerParagraph.index, order);
    }
    const body = joinBlocks(section.bodyIndexes.map((index) => assembled[contentIndexes[index]].text));
    if (body === '') {
        warn(state, 'question-without-body', 'The question has no body text.', pending.markerParagraph.index, order);
    }
    const imageRefs: string[] = [];
    for (const entry of assembled) {
        if (entry !== null) {
            for (const imageId of entry.imageIds) {
                if (!claimedByOption.has(imageId)) {
                    imageRefs.push(imageId);
                }
            }
        }
    }
    return {
        questionType,
        body,
        explanation: buildExplanation(pending.paragraphs, roles, assembled),
        points: attributes.points,
        difficulty: attributes.difficulty,
        order,
        imageRefs,
        knowledgePoints: buildKnowledgePoints(pending.paragraphs, roles),
        options,
        answerMarking: answer.answerMarking,
        answerMarkingCandidates: answer.candidates,
        missingCorrectAnswer: correctCount === 0,
    };
}
function buildExplanation(paragraphs: readonly DocxParagraph[], roles: readonly ParagraphRole[], assembled: readonly AssembledParagraph[]): string {
    const pieces: string[] = [];
    for (let index = 0; index < paragraphs.length; index++) {
        if (roles[index] === 'explanation-start') {
            pieces.push(assembled[index].text.replace(EXPLANATION_PATTERN, ''));
            continue;
        }
        if (roles[index] === 'explanation-continuation') {
            pieces.push(assembled[index].text);
        }
    }
    return joinBlocks(pieces);
}
function buildKnowledgePoints(paragraphs: readonly DocxParagraph[], roles: readonly ParagraphRole[]): DraftKnowledgePointRef[] {
    const refs: DraftKnowledgePointRef[] = [];
    const seen = new Set<string>();
    for (let index = 0; index < paragraphs.length; index++) {
        if (roles[index] !== 'knowledge-points') {
            continue;
        }
        const rest = paragraphs[index].text.replace(KP_PATTERN, '');
        for (const rawName of rest.split(KP_SEPARATOR_PATTERN)) {
            const name = rawName.trim();
            if (name === '') {
                continue;
            }
            const key = name.normalize('NFC').toLowerCase();
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            refs.push({ name, kpMatch: 'unmatched', documentId: null });
        }
    }
    return refs;
}
