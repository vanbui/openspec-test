import { describe, it } from "node:test";
import { expect } from "./expect";
import { buildDocx, type DocxBlockSpec, type DocxMediaSpec, type DocxRunSpec } from '../../../src/lms/docx/docx-writer';
import { buildDraftValidity, buildParseReport, DocxImportError, imagePlaceholder, mapDraftTexts, MAX_DOCX_BYTES, parseDocxTest, renderDraftText, type DocxParseResult, type DocxParseWarningCode, } from '../../../src/lms/docx/index';
const PNG_BYTES = Buffer.from('89504e470d0a1a0a', 'hex');
function paragraphBlock(runs: DocxRunSpec[]): DocxBlockSpec {
    return { kind: 'paragraph', paragraph: { runs } };
}
function textBlock(text: string): DocxBlockSpec {
    return paragraphBlock([{ kind: 'text', text }]);
}
function parse(blocks: readonly DocxBlockSpec[], media?: readonly DocxMediaSpec[]): DocxParseResult {
    return parseDocxTest(buildDocx({ blocks: blocks.slice(), media: media ? media.slice() : undefined }));
}
function codesOf(result: DocxParseResult): DocxParseWarningCode[] {
    return result.draft.warnings.map((warning) => warning.code);
}
const HEADER_BLOCKS: DocxBlockSpec[] = [textBlock('Test title: Import Fixture'), textBlock('Duration (min): 30')];
describe('parseDocxTest — happy path', () => {
    const result = parse([
        ...HEADER_BLOCKS,
        textBlock('【PASSAGE】'),
        textBlock('The passage.'),
        textBlock('【PQUESTION】single · 2 pts'),
        textBlock('Passage question?'),
        textBlock('☑ A. right'),
        textBlock('☐ B. wrong'),
        textBlock('Explanation: because'),
        textBlock('KP: Reading; Comprehension'),
        textBlock('【QUESTION】'),
        textBlock('Standalone?'),
        textBlock('[x] yes'),
        textBlock('[ ] no'),
    ]);
    it('parses a real .docx buffer into a draft', () => {
        expect(result.draft.title).toBe('Import Fixture');
        expect(result.draft.durationSeconds).toBe(1800);
        expect(result.draft.passages).toHaveLength(1);
        expect(result.draft.questions).toHaveLength(1);
        expect(result.draft.warnings).toEqual([]);
    });
    it('computes the report from the finished draft', () => {
        expect(result.draft.report).toEqual({
            passages: 1,
            questions: 2,
            formulas: { total: 0, omml: 0, vision: 0, unresolved: 0 },
            images: { total: 0, uploaded: 0, promotedToFormula: 0 },
            knowledgePoints: { total: 2, exact: 0, fuzzy: 0, unmatched: 2 },
            questionsWithoutCorrectAnswer: 0,
        });
        expect(result.draft.report).toEqual(buildParseReport(result.draft));
    });
    it('produces a draft that can be saved', () => {
        expect(buildDraftValidity(result.draft)).toEqual({ canSave: true, blocking: [] });
    });
    it('has no assets when the document has no images', () => {
        expect(result.assets.size).toBe(0);
    });
});
describe('parseDocxTest — images', () => {
    it('resolves an embedded image into an asset', () => {
        const result = parse([
            ...HEADER_BLOCKS,
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'text', text: 'See ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ], [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }]);
        expect(result.draft.images).toEqual([
            {
                id: 'i1',
                relationshipId: 'rId10',
                partName: 'word/media/image1.png',
                contentType: 'image/png',
                byteSize: PNG_BYTES.length,
                uploadedFileId: null,
            },
        ]);
        expect(result.draft.questions[0].imageRefs).toEqual(['i1']);
        expect(result.draft.questions[0].body).toBe(`See ${imagePlaceholder('i1')}`);
        const asset = result.assets.get('i1')!;
        expect(asset.partName).toBe('word/media/image1.png');
        expect(asset.contentType).toBe('image/png');
        expect(asset.data.equals(PNG_BYTES)).toBe(true);
        expect(result.draft.report.images).toEqual({ total: 1, uploaded: 0, promotedToFormula: 0 });
    });
    it('blocks Save while a referenced image has not been uploaded', () => {
        const result = parse([
            ...HEADER_BLOCKS,
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'image', relationshipId: 'rId10' },
                { kind: 'text', text: ' q?' },
            ]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ], [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }]);
        const validity = buildDraftValidity(result.draft);
        expect(validity.canSave).toBe(false);
        expect(validity.blocking.map((issue) => issue.code)).toContain('image-not-uploaded');
    });
    it('reads a part once and shares the buffer between occurrences of the same image', () => {
        const result = parse([
            ...HEADER_BLOCKS,
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'image', relationshipId: 'rId10' },
                { kind: 'text', text: ' and ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ], [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }]);
        expect(result.draft.images.map((image) => image.id)).toEqual(['i1', 'i2']);
        expect(result.assets.size).toBe(2);
        expect(result.assets.get('i1')!.data).toBe(result.assets.get('i2')!.data);
    });
    it('skips an external image and leaves nothing dangling', () => {
        const result = parse([
            ...HEADER_BLOCKS,
            textBlock('【PASSAGE】'),
            paragraphBlock([
                { kind: 'text', text: 'passage ' },
                { kind: 'image', relationshipId: 'rIdExternal' },
            ]),
            textBlock('【PQUESTION】'),
            textBlock('q?'),
            paragraphBlock([
                { kind: 'text', text: '☑ A. see ' },
                { kind: 'image', relationshipId: 'rIdExternal' },
            ]),
            textBlock('☐ B. b'),
        ], [
            {
                relationshipId: 'rIdExternal',
                target: 'https://example.com/remote.png',
                data: Buffer.alloc(0),
                external: true,
            },
        ]);
        expect(codesOf(result)).toContain('external-image-skipped');
        expect(result.draft.images).toEqual([]);
        expect(result.assets.size).toBe(0);
        expect(result.draft.passages[0].imageRefs).toEqual([]);
        expect(result.draft.passages[0].body).toBe('passage');
        const question = result.draft.passages[0].questions[0];
        expect(question.imageRefs).toEqual([]);
        expect(question.options[0].text).toBe('see');
        expect(result.draft.report.images).toEqual({ total: 0, uploaded: 0, promotedToFormula: 0 });
    });
    it('warns and drops a broken relationship reference', () => {
        const result = parse([
            ...HEADER_BLOCKS,
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'text', text: 'q ' },
                { kind: 'image', relationshipId: 'rIdMissing' },
            ]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ]);
        expect(codesOf(result)).toContain('unresolved-image-reference');
        expect(result.draft.images).toEqual([]);
        expect(result.assets.size).toBe(0);
        expect(result.draft.questions[0].imageRefs).toEqual([]);
        expect(result.draft.questions[0].body).toBe('q');
        const warning = result.draft.warnings.find((candidate) => candidate.code === 'unresolved-image-reference')!;
        expect(warning.paragraph).toBe(4);
    });
    it('keeps the surviving image when only one of two references is broken', () => {
        const result = parse([
            ...HEADER_BLOCKS,
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'image', relationshipId: 'rIdMissing' },
                { kind: 'text', text: ' q ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ], [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }]);
        expect(result.draft.images.map((image) => image.id)).toEqual(['i2']);
        expect(result.draft.questions[0].imageRefs).toEqual(['i2']);
        expect(result.draft.questions[0].body).toBe(`q ${imagePlaceholder('i2')}`);
        expect(Array.from(result.assets.keys())).toEqual(['i2']);
    });
});
const UNREADABLE_MEDIA = Buffer.from('EDBRIGHT-UNREADABLE-MEDIA-PAYLOAD', 'utf8');
function withCorruptMedia(docx: Buffer): Buffer {
    const offset = docx.indexOf(UNREADABLE_MEDIA);
    expect(offset).toBeGreaterThan(-1);
    const corrupted = Buffer.from(docx);
    corrupted[offset] = corrupted[offset] ^ 0xff;
    return corrupted;
}
function parseWithUnreadableMedia(blocks: readonly DocxBlockSpec[]): DocxParseResult {
    const docx = buildDocx({
        blocks: blocks.slice(),
        media: [{ relationshipId: 'rId10', target: 'media/image1.png', data: UNREADABLE_MEDIA }],
    });
    return parseDocxTest(withCorruptMedia(docx));
}
function anchorCount(result: DocxParseResult): number {
    const anchorPrefix = imagePlaceholder('').slice(0, -1);
    return mapDraftTexts(result.draft, (entry) => entry.text.split(anchorPrefix).length - 1).reduce((total, count) => total + count, 0);
}
describe('parseDocxTest — unreadable embedded media', () => {
    const result = parseWithUnreadableMedia([
        ...HEADER_BLOCKS,
        textBlock('【PASSAGE】'),
        paragraphBlock([
            { kind: 'text', text: 'passage ' },
            { kind: 'image', relationshipId: 'rId10' },
        ]),
        textBlock('【PQUESTION】'),
        paragraphBlock([
            { kind: 'text', text: 'q body ' },
            { kind: 'image', relationshipId: 'rId10' },
        ]),
        paragraphBlock([
            { kind: 'text', text: '☑ A. see ' },
            { kind: 'image', relationshipId: 'rId10' },
        ]),
        textBlock('☐ B. b'),
        paragraphBlock([
            { kind: 'text', text: 'Explanation: because ' },
            { kind: 'image', relationshipId: 'rId10' },
        ]),
    ]);
    it('parses the rest of the document — only the media part is unreadable', () => {
        expect(result.draft.title).toBe('Import Fixture');
        expect(result.draft.passages).toHaveLength(1);
    });
    it('warns once per occurrence that the image part could not be read', () => {
        const warnings = result.draft.warnings.filter((warning) => warning.code === 'unresolved-image-reference');
        expect(warnings).toHaveLength(4);
        expect(warnings[0].message).toContain('word/media/image1.png');
    });
    it('leaves no registry entry and no asset behind', () => {
        expect(result.draft.images).toEqual([]);
        expect(result.assets.size).toBe(0);
        expect(result.draft.report.images).toEqual({ total: 0, uploaded: 0, promotedToFormula: 0 });
    });
    it('removes every anchor and every imageRefs entry, in a passage body, a question body, an explanation and an option', () => {
        const passage = result.draft.passages[0];
        const question = passage.questions[0];
        expect(passage.imageRefs).toEqual([]);
        expect(passage.body).toBe('passage');
        expect(question.imageRefs).toEqual([]);
        expect(question.body).toBe('q body');
        expect(question.explanation).toBe('because');
        expect(question.options[0].text).toBe('see');
        expect(anchorCount(result)).toBe(0);
    });
    it('the surviving draft is internally consistent (nothing dangling blocks Save)', () => {
        expect(buildDraftValidity(result.draft).blocking.map((issue) => issue.code)).not.toContain('unknown-image-reference');
    });
    it('drops both occurrences when the same unreadable part is referenced twice', () => {
        const twice = parseWithUnreadableMedia([
            ...HEADER_BLOCKS,
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'image', relationshipId: 'rId10' },
                { kind: 'text', text: ' and ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ]);
        expect(twice.draft.warnings.filter((warning) => warning.code === 'unresolved-image-reference')).toHaveLength(2);
        expect(twice.draft.images).toEqual([]);
        expect(twice.assets.size).toBe(0);
        expect(twice.draft.questions[0].imageRefs).toEqual([]);
        expect(twice.draft.questions[0].body).toBe('and');
        expect(anchorCount(twice)).toBe(0);
    });
});
describe('parseDocxTest — formulas', () => {
    it('carries OMML formulas through as unresolved registry entries', () => {
        const result = parse([
            ...HEADER_BLOCKS,
            textBlock('【QUESTION】'),
            paragraphBlock([
                { kind: 'text', text: 'Solve ' },
                { kind: 'omml', xml: '<m:r><m:t>x</m:t></m:r>' },
            ]),
            paragraphBlock([{ kind: 'omml', xml: '<m:r><m:t>y</m:t></m:r>', display: true }]),
            textBlock('☑ A. a'),
            textBlock('☐ B. b'),
        ]);
        expect(result.draft.formulas.map((formula) => formula.id)).toEqual(['f1', 'f2']);
        expect(result.draft.formulas.map((formula) => formula.display)).toEqual([false, true]);
        expect(result.draft.formulas[0].formulaSource).toBeNull();
        expect(result.draft.formulas[0].latex).toBe('');
        expect(result.draft.formulas[0].ommlXml).toContain('xmlns:m=');
        expect(result.draft.report.formulas).toEqual({ total: 2, omml: 0, vision: 0, unresolved: 2 });
        expect(renderDraftText(result.draft.questions[0].body, result.draft.formulas)).toContain('⟦formula:f1⟧');
        expect(buildDraftValidity(result.draft).blocking.map((issue) => issue.code)).toContain('unresolved-formula');
    });
});
describe('parseDocxTest — errors and content problems', () => {
    it('throws a DocxImportError for something that is not a zip', () => {
        let thrown: unknown;
        try {
            parseDocxTest(Buffer.from('this is not a docx', 'utf8'));
        }
        catch (err) {
            thrown = err;
        }
        expect(thrown).toBeInstanceOf(DocxImportError);
        expect((thrown as DocxImportError).code).toBe('not-a-zip');
    });
    it('warns rather than throws when the document has no questions', () => {
        const result = parse([...HEADER_BLOCKS]);
        expect(codesOf(result)).toEqual(['no-questions']);
        expect(result.draft.report.questions).toBe(0);
        expect(buildDraftValidity(result.draft).blocking.map((issue) => issue.code)).toContain('no-questions');
    });
    it('re-exports the contract so #664/#665 import from one place', () => {
        expect(typeof parseDocxTest).toBe('function');
        expect(typeof buildParseReport).toBe('function');
        expect(typeof buildDraftValidity).toBe('function');
        expect(typeof renderDraftText).toBe('function');
        expect(MAX_DOCX_BYTES).toBe(20 * 1024 * 1024);
    });
});
