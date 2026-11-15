import { scanOptionPrefix } from './answer-marking';
import { warn, type BuildState } from './build-state';
import type { DocxParagraph } from './extract';
function positionalFallbackApplies(paragraphs: readonly DocxParagraph[]): boolean {
    if (paragraphs.length < 3) {
        return false;
    }
    const trailing = paragraphs.slice(1);
    for (const paragraph of trailing) {
        if (!isSingleLine(paragraph)) {
            return false;
        }
    }
    const boldCount = trailing.filter((paragraph) => paragraph.allBold === true).length;
    return boldCount >= 1 && boldCount < trailing.length;
}
function isSingleLine(paragraph: DocxParagraph): boolean {
    if (typeof paragraph.text === 'string' && paragraph.text.indexOf('\n') >= 0) {
        return false;
    }
    const inlines = Array.isArray(paragraph.inlines) ? paragraph.inlines : [];
    return !inlines.some((inline) => inline.kind === 'break');
}
export interface OptionSection {
    bodyIndexes: number[];
    optionGroups: number[][];
}
export function splitOptionSection(state: BuildState, contentParagraphs: readonly DocxParagraph[], order: number, markerParagraphIndex: number): OptionSection {
    let firstOption = -1;
    for (let index = 0; index < contentParagraphs.length; index++) {
        if (scanOptionPrefix(contentParagraphs[index]).isOptionLine) {
            firstOption = index;
            break;
        }
    }
    if (firstOption >= 0) {
        const bodyIndexes: number[] = [];
        for (let index = 0; index < firstOption; index++) {
            bodyIndexes.push(index);
        }
        const optionGroups: number[][] = [];
        for (let index = firstOption; index < contentParagraphs.length; index++) {
            if (optionGroups.length === 0 || scanOptionPrefix(contentParagraphs[index]).isOptionLine) {
                optionGroups.push([index]);
            }
            else {
                optionGroups[optionGroups.length - 1].push(index);
            }
        }
        return { bodyIndexes, optionGroups };
    }
    if (positionalFallbackApplies(contentParagraphs)) {
        const optionGroups: number[][] = [];
        for (let index = 1; index < contentParagraphs.length; index++) {
            optionGroups.push([index]);
        }
        warn(state, 'options-inferred-by-position', 'No option markers were found; the paragraphs after the first were imported as options because some of them are bold.', markerParagraphIndex, order);
        return { bodyIndexes: [0], optionGroups };
    }
    warn(state, 'question-without-options', 'No options could be identified in the question block; none were invented.', markerParagraphIndex, order);
    return { bodyIndexes: contentParagraphs.map((_paragraph, index) => index), optionGroups: [] };
}
