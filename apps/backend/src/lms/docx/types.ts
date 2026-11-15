export type FormulaSource = 'omml' | 'vision';
export type KpMatchKind = 'exact' | 'fuzzy' | 'unmatched';
export const FORMULA_PLACEHOLDER_PATTERN: RegExp = /⟦formula:([A-Za-z0-9_-]+)⟧/g;
export const IMAGE_PLACEHOLDER_PATTERN: RegExp = /⟦image:([A-Za-z0-9_-]+)⟧/g;
export function formulaPlaceholder(id: string): string {
    return `⟦formula:${id}⟧`;
}
export function imagePlaceholder(id: string): string {
    return `⟦image:${id}⟧`;
}
export interface DraftFormula {
    id: string;
    formulaSource: FormulaSource | null;
    latex: string;
    display: boolean;
    ommlXml?: string;
    fromImageId?: string;
    error?: string;
}
export interface DraftImage {
    id: string;
    relationshipId: string;
    partName: string;
    contentType: string;
    byteSize: number;
    uploadedFileId: number | null;
    promotedToFormulaId?: string;
}
export interface DraftKnowledgePointRef {
    name: string;
    kpMatch: KpMatchKind;
    documentId: string | null;
    matchedTitle?: string;
}
export interface DraftOption {
    text: string;
    isCorrect: boolean;
    imageRef?: string | null;
}
export type AnswerMarkingKind = 'unicode-checkbox' | 'wingdings' | 'bold' | 'ascii';
export interface AnswerMarkingCandidate {
    kind: AnswerMarkingKind;
    completeness: 'complete' | 'partial';
    correctOptionIndexes: number[];
}
export interface DraftQuestion {
    questionType: 'single' | 'multiple';
    body: string;
    explanation: string;
    points: number;
    difficulty: number | null;
    order: number;
    imageRefs: string[];
    knowledgePoints: DraftKnowledgePointRef[];
    options: DraftOption[];
    answerMarking: AnswerMarkingKind | null;
    answerMarkingCandidates: AnswerMarkingCandidate[];
    missingCorrectAnswer: boolean;
}
export interface DraftPassage {
    body: string;
    imageRefs: string[];
    questions: DraftQuestion[];
}
export interface DocxParseReport {
    passages: number;
    questions: number;
    formulas: {
        total: number;
        omml: number;
        vision: number;
        unresolved: number;
    };
    images: {
        total: number;
        uploaded: number;
        promotedToFormula: number;
    };
    knowledgePoints: {
        total: number;
        exact: number;
        fuzzy: number;
        unmatched: number;
    };
    questionsWithoutCorrectAnswer: number;
}
export type DocxParseWarningCode = 'missing-title' | 'missing-duration' | 'invalid-duration' | 'invalid-points' | 'invalid-difficulty' | 'unknown-attribute' | 'orphan-question-block' | 'passage-without-questions' | 'question-without-body' | 'question-without-options' | 'question-too-few-options' | 'empty-option-text' | 'option-multiple-images' | 'question-without-correct-answer' | 'mixed-answer-marking' | 'partial-answer-marking' | 'options-inferred-by-position' | 'single-with-multiple-correct' | 'text-outside-block' | 'external-image-skipped' | 'unresolved-image-reference' | 'placeholder-collision' | 'no-questions';
export interface DocxParseWarning {
    code: DocxParseWarningCode;
    message: string;
    paragraph?: number;
    questionOrder?: number;
}
export interface DocxImportDraft {
    title: string;
    durationSeconds: number;
    passages: DraftPassage[];
    questions: DraftQuestion[];
    formulas: DraftFormula[];
    images: DraftImage[];
    report: DocxParseReport;
    warnings: DocxParseWarning[];
}
export interface DocxImageAsset {
    id: string;
    partName: string;
    contentType: string;
    data: Buffer;
}
export interface DocxParseResult {
    draft: DocxImportDraft;
    assets: Map<string, DocxImageAsset>;
}
export interface DocxEnrichmentInput {
    result: DocxParseResult;
    target: DocxEnrichmentTarget;
}
export type DocxEnrichmentTarget = {
    type: 'module';
    moduleDocumentId: string;
} | {
    type: 'entrance';
    subjectLevelDocumentId: string;
};
export interface DocxEnrichmentResult {
    draft: DocxImportDraft;
}
export type DocxImportErrorCode = 'file-too-large' | 'not-a-zip' | 'zip-unsupported' | 'zip-too-many-entries' | 'zip-too-large' | 'zip-unsafe-path' | 'zip-corrupt' | 'not-a-docx' | 'xml-doctype-rejected' | 'xml-malformed' | 'document-too-complex';
export class DocxImportError extends Error {
    readonly code: DocxImportErrorCode;
    constructor(code: DocxImportErrorCode, message: string) {
        super(message);
        this.name = 'DocxImportError';
        this.code = code;
        Object.setPrototypeOf(this, DocxImportError.prototype);
    }
}
export interface DraftValidity {
    canSave: boolean;
    blocking: DraftBlockingIssue[];
}
export interface DraftIssueLocation {
    ownerKind?: 'passage' | 'question';
    passageIndex?: number;
    questionIndex?: number;
    knowledgePointIndex?: number;
    field?: 'title' | 'duration' | 'body' | 'explanation' | 'option' | 'order' | 'points' | 'difficulty';
    optionIndex?: number;
    formulaId?: string;
    imageId?: string;
}
export interface DraftBlockingIssue {
    code: 'missing-title' | 'missing-duration' | 'no-questions' | 'question-without-body' | 'question-too-few-options' | 'empty-option-text' | 'question-without-correct-answer' | 'single-with-multiple-correct' | 'unresolved-formula' | 'image-not-uploaded' | 'invalid-duration' | 'invalid-points' | 'invalid-difficulty' | 'invalid-order' | 'duplicate-question-order' | 'invalid-media-id' | 'duplicate-formula-id' | 'duplicate-image-id' | 'unknown-formula-reference' | 'unknown-image-reference' | 'orphan-formula' | 'orphan-image' | 'duplicate-formula-anchor' | 'duplicate-image-anchor' | 'image-refs-mismatch' | 'broken-image-promotion' | 'invalid-formula-state' | 'invalid-image-state' | 'invalid-knowledge-point';
    message: string;
    questionOrder?: number;
    location?: DraftIssueLocation;
}
export const MAX_DOCX_BYTES = 20 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 512;
export const MAX_TOTAL_DECOMPRESSED_BYTES = 64 * 1024 * 1024;
export const MAX_ENTRY_DECOMPRESSED_BYTES = 32 * 1024 * 1024;
export const MAX_XML_PART_BYTES = 16 * 1024 * 1024;
export const MAX_PARAGRAPHS = 10000;
export const MAX_INLINES_PER_PARAGRAPH = 2000;
export const MAX_QUESTIONS = 2000;
export const MAX_IMAGES = 500;
export const MAX_FORMULAS = 2000;
