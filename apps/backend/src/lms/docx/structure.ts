import { createState, warn, type BuildState, type StructureImageOccurrence } from './build-state';
import type { DocxParagraph, ExtractedDocument } from './extract';
import { parseHeader } from './header';
import { findFirstMarker, matchMarker } from './markers';
import { buildQuestion, type PendingQuestion } from './questions';
import { assembleParagraph, joinBlocks } from './text-assembly';
import type { DocxImportDraft, DraftPassage, DraftQuestion } from './types';
export type { StructureImageOccurrence } from './build-state';
export interface StructureResult {
    draft: Omit<DocxImportDraft, 'report'>;
    imageOccurrences: StructureImageOccurrence[];
}
interface PendingPassage {
    markerParagraph: DocxParagraph;
    bodyParagraphs: DocxParagraph[];
    questions: DraftQuestion[];
    body: string;
    imageRefs: string[];
    bodyAssembled: boolean;
}
function ensurePassageBody(state: BuildState, passage: PendingPassage | null): void {
    if (passage === null || passage.bodyAssembled) {
        return;
    }
    passage.bodyAssembled = true;
    const texts: string[] = [];
    for (const paragraph of passage.bodyParagraphs) {
        const assembled = assembleParagraph(state, paragraph);
        texts.push(assembled.text);
        for (const imageId of assembled.imageIds) {
            passage.imageRefs.push(imageId);
        }
    }
    passage.body = joinBlocks(texts);
}
export function buildDraft(doc: ExtractedDocument): StructureResult {
    const state = createState();
    const paragraphs: DocxParagraph[] = doc !== null && Array.isArray(doc.paragraphs) ? doc.paragraphs : [];
    const firstMarkerIndex = findFirstMarker(paragraphs);
    const header = parseHeader(state, firstMarkerIndex < 0 ? paragraphs : paragraphs.slice(0, firstMarkerIndex));
    const passages: DraftPassage[] = [];
    const standaloneQuestions: DraftQuestion[] = [];
    let passage: PendingPassage | null = null;
    let question: PendingQuestion | null = null;
    const flushQuestion = (): void => {
        if (question === null) {
            return;
        }
        const pending = question;
        question = null;
        pending.target.push(buildQuestion(state, pending));
    };
    const closePassage = (): void => {
        if (passage === null) {
            return;
        }
        ensurePassageBody(state, passage);
        if (passage.questions.length === 0) {
            warn(state, 'passage-without-questions', 'The passage has no 【PQUESTION】 blocks; it was kept so it can be reviewed.', passage.markerParagraph.index);
        }
        passages.push({ body: passage.body, imageRefs: passage.imageRefs, questions: passage.questions });
        passage = null;
    };
    for (let index = firstMarkerIndex < 0 ? paragraphs.length : firstMarkerIndex; index < paragraphs.length; index++) {
        const paragraph = paragraphs[index];
        const marker = matchMarker(paragraph.text);
        if (marker === null) {
            if (question !== null) {
                question.paragraphs.push(paragraph);
            }
            else if (passage !== null) {
                passage.bodyParagraphs.push(paragraph);
            }
            else if (paragraph.text.trim() !== '') {
                warn(state, 'text-outside-block', 'Text outside any 【PASSAGE】/【QUESTION】/【PQUESTION】 block was ignored.', paragraph.index);
            }
            continue;
        }
        ensurePassageBody(state, passage);
        flushQuestion();
        if (marker.kind === 'passage') {
            closePassage();
            if (marker.attributes !== '') {
                warn(state, 'unknown-attribute', `Unrecognised text ${JSON.stringify(marker.attributes)} after the 【PASSAGE】 marker was ignored.`, paragraph.index);
            }
            passage = {
                markerParagraph: paragraph,
                bodyParagraphs: [],
                questions: [],
                body: '',
                imageRefs: [],
                bodyAssembled: false,
            };
            continue;
        }
        if (marker.kind === 'standalone-question') {
            closePassage();
        }
        const orphan = marker.kind === 'passage-question' && passage === null;
        question = {
            markerParagraph: paragraph,
            attributes: marker.attributes,
            orphan,
            target: passage !== null && marker.kind === 'passage-question' ? passage.questions : standaloneQuestions,
            paragraphs: [],
        };
    }
    ensurePassageBody(state, passage);
    flushQuestion();
    closePassage();
    const totalQuestions = passages.reduce((sum, entry) => sum + entry.questions.length, 0) + standaloneQuestions.length;
    if (totalQuestions === 0) {
        warn(state, 'no-questions', 'The document contains no 【QUESTION】 or 【PQUESTION】 blocks.');
    }
    return {
        draft: {
            title: header.title,
            durationSeconds: header.durationSeconds,
            passages,
            questions: standaloneQuestions,
            formulas: state.formulas,
            images: state.images,
            warnings: state.warnings,
        },
        imageOccurrences: state.occurrences,
    };
}
