import { allocateFormula, allocateImage, warn, type BuildState } from './build-state';
import type { DocxParagraph } from './extract';
import { FORMULA_PLACEHOLDER_PATTERN, formulaPlaceholder, IMAGE_PLACEHOLDER_PATTERN, imagePlaceholder } from './types';
interface TextAnchor {
    offset: number;
    token: string;
}
interface TextRange {
    start: number;
    end: number;
}
export interface AssembledParagraph {
    text: string;
    imageIds: string[];
}
function findForgedPlaceholders(raw: string): TextRange[] {
    const pattern = new RegExp(`${FORMULA_PLACEHOLDER_PATTERN.source}|${IMAGE_PLACEHOLDER_PATTERN.source}`, 'g');
    const ranges: TextRange[] = [];
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(raw)) !== null) {
        if (match[0].length === 0) {
            pattern.lastIndex += 1;
            continue;
        }
        ranges.push({ start: match.index, end: match.index + match[0].length });
    }
    return ranges;
}
function splice(raw: string, anchors: readonly TextAnchor[], ranges: readonly TextRange[]): string {
    const pieces: string[] = [];
    let position = 0;
    let anchorIndex = 0;
    let rangeIndex = 0;
    while (anchorIndex < anchors.length || rangeIndex < ranges.length) {
        const nextAnchor = anchorIndex < anchors.length ? anchors[anchorIndex].offset : Number.MAX_SAFE_INTEGER;
        const nextRange = rangeIndex < ranges.length ? ranges[rangeIndex].start : Number.MAX_SAFE_INTEGER;
        if (nextAnchor <= nextRange) {
            if (nextAnchor > position) {
                pieces.push(raw.slice(position, nextAnchor));
                position = nextAnchor;
            }
            pieces.push(anchors[anchorIndex].token);
            anchorIndex += 1;
            continue;
        }
        if (ranges[rangeIndex].start > position) {
            pieces.push(raw.slice(position, ranges[rangeIndex].start));
        }
        position = Math.max(position, ranges[rangeIndex].end);
        rangeIndex += 1;
    }
    pieces.push(raw.slice(position));
    return pieces.join('');
}
export function assembleParagraph(state: BuildState, paragraph: DocxParagraph): AssembledParagraph {
    const inlines = Array.isArray(paragraph.inlines) ? paragraph.inlines : [];
    const anchors: TextAnchor[] = [];
    const imageIds: string[] = [];
    const rawPieces: string[] = [];
    let rawLength = 0;
    for (const inline of inlines) {
        if (inline.kind === 'text') {
            rawPieces.push(inline.text);
            rawLength += inline.text.length;
            continue;
        }
        if (inline.kind === 'sym') {
            const character = String.fromCharCode(inline.charCode);
            rawPieces.push(character);
            rawLength += character.length;
            continue;
        }
        if (inline.kind === 'break') {
            rawPieces.push('\n');
            rawLength += 1;
            continue;
        }
        if (inline.kind === 'omml') {
            anchors.push({
                offset: rawLength,
                token: formulaPlaceholder(allocateFormula(state, inline.xml, inline.display === true)),
            });
            continue;
        }
        const imageId = allocateImage(state, inline.relationshipId, paragraph.index);
        imageIds.push(imageId);
        anchors.push({ offset: rawLength, token: imagePlaceholder(imageId) });
    }
    const raw = rawPieces.join('');
    const forged = findForgedPlaceholders(raw);
    if (forged.length > 0) {
        warn(state, 'placeholder-collision', 'The document contains text that looks like a generated formula/image placeholder; it was removed.', paragraph.index);
    }
    return { text: splice(raw, anchors, forged), imageIds };
}
export function joinBlocks(texts: readonly string[]): string {
    return texts
        .map((text) => text.trim())
        .filter((text) => text !== '')
        .join('\n\n');
}
