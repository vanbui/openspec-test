import type { DocxParagraph } from './extract';
const MARKER_PATTERN = /^\s*(?:【\s*([A-Za-z]+)\s*】|\[\s*([A-Za-z]+)\s*\])\s*/;
export type MarkerKind = 'passage' | 'passage-question' | 'standalone-question';
export interface MarkerMatch {
    kind: MarkerKind;
    attributes: string;
}
export function matchMarker(text: string): MarkerMatch | null {
    if (typeof text !== 'string') {
        return null;
    }
    const match = MARKER_PATTERN.exec(text);
    if (match === null) {
        return null;
    }
    const keyword = (match[1] !== undefined ? match[1] : match[2]).toUpperCase();
    const attributes = text.slice(match[0].length).trim();
    if (keyword === 'PASSAGE') {
        return { kind: 'passage', attributes };
    }
    if (keyword === 'QUESTION' || keyword === 'Q') {
        return { kind: 'standalone-question', attributes };
    }
    if (keyword === 'PQUESTION' || keyword === 'PQ') {
        return { kind: 'passage-question', attributes };
    }
    return null;
}
export function findFirstMarker(paragraphs: readonly DocxParagraph[]): number {
    for (let index = 0; index < paragraphs.length; index++) {
        if (matchMarker(paragraphs[index].text) !== null) {
            return index;
        }
    }
    return -1;
}
