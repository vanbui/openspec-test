import { DocxImportError, MAX_FORMULAS, MAX_IMAGES, MAX_QUESTIONS, type DocxParseWarning, type DocxParseWarningCode, type DraftFormula, type DraftImage, } from './types';
export interface StructureImageOccurrence {
    id: string;
    relationshipId: string;
    paragraph: number;
}
export interface BuildState {
    warnings: DocxParseWarning[];
    formulas: DraftFormula[];
    images: DraftImage[];
    occurrences: StructureImageOccurrence[];
    nextFormula: number;
    nextImage: number;
    nextOrder: number;
}
export function createState(): BuildState {
    return { warnings: [], formulas: [], images: [], occurrences: [], nextFormula: 1, nextImage: 1, nextOrder: 1 };
}
export function warn(state: BuildState, code: DocxParseWarningCode, message: string, paragraph?: number, questionOrder?: number): void {
    const warning: DocxParseWarning = { code, message };
    if (typeof paragraph === 'number') {
        warning.paragraph = paragraph;
    }
    if (typeof questionOrder === 'number') {
        warning.questionOrder = questionOrder;
    }
    state.warnings.push(warning);
}
export function allocateOrder(state: BuildState): number {
    if (state.nextOrder > MAX_QUESTIONS) {
        throw new DocxImportError('document-too-complex', `The document has more than ${MAX_QUESTIONS} questions`);
    }
    const order = state.nextOrder;
    state.nextOrder += 1;
    return order;
}
export function allocateFormula(state: BuildState, xml: string, display: boolean): string {
    if (state.formulas.length >= MAX_FORMULAS) {
        throw new DocxImportError('document-too-complex', `The document has more than ${MAX_FORMULAS} equations`);
    }
    const id = `f${state.nextFormula}`;
    state.nextFormula += 1;
    state.formulas.push({ id, formulaSource: null, latex: '', display, ommlXml: xml });
    return id;
}
export function allocateImage(state: BuildState, relationshipId: string, paragraph: number): string {
    if (state.images.length >= MAX_IMAGES) {
        throw new DocxImportError('document-too-complex', `The document has more than ${MAX_IMAGES} images`);
    }
    const id = `i${state.nextImage}`;
    state.nextImage += 1;
    state.images.push({ id, relationshipId, partName: '', contentType: '', byteSize: 0, uploadedFileId: null });
    state.occurrences.push({ id, relationshipId, paragraph });
    return id;
}
