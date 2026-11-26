import { buildParseReport } from './contract';
import { extractDocument, type ExtractedDocument } from './extract';
import { buildDraft, type StructureImageOccurrence } from './structure';
import { IMAGE_PLACEHOLDER_PATTERN, type DocxImageAsset, type DocxImportDraft, type DocxParseResult, type DocxParseWarning, type DraftImage, type DraftPassage, type DraftQuestion, } from './types';
import { openDocxZip, type ZipArchive } from './zip-reader';
export * from './contract';
export * from './types';
export function parseDocxTest(buffer: Buffer): DocxParseResult {
    const zip = openDocxZip(buffer);
    const document = extractDocument(zip);
    const structure = buildDraft(document);
    const warnings: DocxParseWarning[] = structure.draft.warnings.slice();
    const resolution = resolveImages(zip, document, structure.imageOccurrences, warnings);
    const draftWithoutReport: Omit<DocxImportDraft, 'report'> = {
        title: structure.draft.title,
        durationSeconds: structure.draft.durationSeconds,
        passages: structure.draft.passages.map((passage) => cleanPassage(passage, resolution.dropped)),
        questions: structure.draft.questions.map((question) => cleanQuestion(question, resolution.dropped)),
        formulas: structure.draft.formulas,
        images: resolution.images,
        warnings,
    };
    return {
        draft: { ...draftWithoutReport, report: buildParseReport(draftWithoutReport) },
        assets: resolution.assets,
    };
}
interface ImageResolution {
    images: DraftImage[];
    assets: Map<string, DocxImageAsset>;
    dropped: Set<string>;
}
function resolveImages(zip: ZipArchive, document: ExtractedDocument, occurrences: readonly StructureImageOccurrence[], warnings: DocxParseWarning[]): ImageResolution {
    const images: DraftImage[] = [];
    const assets = new Map<string, DocxImageAsset>();
    const dropped = new Set<string>();
    const bytesByPart = new Map<string, Buffer>();
    for (const occurrence of occurrences) {
        const relationship = document.relationships.get(occurrence.relationshipId);
        if (relationship === undefined) {
            dropped.add(occurrence.id);
            warnings.push({
                code: 'unresolved-image-reference',
                message: `An image refers to the relationship ${JSON.stringify(occurrence.relationshipId)}, which the document does not define or which points at a missing part; the image was skipped.`,
                paragraph: occurrence.paragraph,
            });
            continue;
        }
        if (relationship.external) {
            dropped.add(occurrence.id);
            warnings.push({
                code: 'external-image-skipped',
                message: `An image links to the external target ${JSON.stringify(relationship.partName)} instead of being embedded; it was skipped.`,
                paragraph: occurrence.paragraph,
            });
            continue;
        }
        const partName = relationship.partName;
        let data = bytesByPart.get(partName);
        if (data === undefined) {
            try {
                data = zip.read(partName);
            }
            catch (err) {
                dropped.add(occurrence.id);
                warnings.push({
                    code: 'unresolved-image-reference',
                    message: `The image part ${JSON.stringify(partName)} could not be read; the image was skipped.`,
                    paragraph: occurrence.paragraph,
                });
                continue;
            }
            bytesByPart.set(partName, data);
        }
        const contentType = document.contentTypeFor(partName);
        images.push({
            id: occurrence.id,
            relationshipId: occurrence.relationshipId,
            partName,
            contentType,
            byteSize: data.length,
            uploadedFileId: null,
        });
        assets.set(occurrence.id, { id: occurrence.id, partName, contentType, data });
    }
    return { images, assets, dropped };
}
function cleanPassage(passage: DraftPassage, dropped: ReadonlySet<string>): DraftPassage {
    if (dropped.size === 0) {
        return passage;
    }
    return {
        body: stripDroppedAnchors(passage.body, dropped),
        imageRefs: passage.imageRefs.filter((imageId) => !dropped.has(imageId)),
        questions: passage.questions.map((question) => cleanQuestion(question, dropped)),
    };
}
export function cleanQuestion(question: DraftQuestion, dropped: ReadonlySet<string>): DraftQuestion {
    if (dropped.size === 0) {
        return question;
    }
    return {
        ...question,
        body: stripDroppedAnchors(question.body, dropped),
        explanation: stripDroppedAnchors(question.explanation, dropped),
        imageRefs: question.imageRefs.filter((imageId) => !dropped.has(imageId)),
        // 08-REVIEW B-WR-02: keep an option's own image unless that image was the one dropped.
        options: question.options.map((option) => ({
            text: stripDroppedAnchors(option.text, dropped),
            isCorrect: option.isCorrect,
            ...(option.imageRef && !dropped.has(option.imageRef) ? { imageRef: option.imageRef } : {}),
        })),
    };
}
function stripDroppedAnchors(text: string, dropped: ReadonlySet<string>): string {
    if (typeof text !== 'string' || text === '' || dropped.size === 0) {
        return text;
    }
    const pattern = new RegExp(IMAGE_PLACEHOLDER_PATTERN.source, IMAGE_PLACEHOLDER_PATTERN.flags);
    const stripped = text.replace(pattern, (match, imageId: string) => (dropped.has(imageId) ? '' : match));
    return stripped === text ? text : stripped.trim();
}
