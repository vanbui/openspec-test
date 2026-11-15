import { XMLValidator } from 'fast-xml-parser';
import { describe, it } from "node:test";
import { expect } from "./expect";
import { buildDocx, buildSimpleDocx, type DocxBlockSpec, type DocxRunSpec } from '../../../src/lms/docx/docx-writer';
import { extractDocument, type DocxInline, type ExtractedDocument } from '../../../src/lms/docx/extract';
import { DocxImportError, MAX_INLINES_PER_PARAGRAPH, MAX_PARAGRAPHS } from '../../../src/lms/docx/types';
import { openDocxZip } from '../../../src/lms/docx/zip-reader';
import { writeZip } from '../../../src/lms/docx/zip-writer';
const PNG_BYTES = Buffer.from('89504e470d0a1a0a', 'hex');
const DOCUMENT_NAMESPACES = [
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
    'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"',
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
    'xmlns:v="urn:schemas-microsoft-com:vml"',
    'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"',
    'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"',
].join(' ');
const PACKAGE_RELS_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rIdOfficeDocument" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';
const MINIMAL_CONTENT_TYPES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '</Types>';
interface RawPart {
    name: string;
    data: string | Buffer;
}
function packageOf(parts: readonly RawPart[]): Buffer {
    return writeZip(parts.map((part) => ({
        name: part.name,
        data: typeof part.data === 'string' ? Buffer.from(part.data, 'utf8') : part.data,
    })));
}
function documentXml(bodyXml: string): string {
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<w:document ${DOCUMENT_NAMESPACES}><w:body>${bodyXml}<w:sectPr/></w:body></w:document>`);
}
function rawDocx(bodyXml: string, extraParts: readonly RawPart[] = []): Buffer {
    return packageOf([
        { name: '[Content_Types].xml', data: MINIMAL_CONTENT_TYPES_XML },
        { name: '_rels/.rels', data: PACKAGE_RELS_XML },
        { name: 'word/document.xml', data: documentXml(bodyXml) },
        ...extraParts,
    ]);
}
function extractRaw(bodyXml: string, extraParts: readonly RawPart[] = []): ExtractedDocument {
    return extractDocument(openDocxZip(rawDocx(bodyXml, extraParts)));
}
function extractSpec(blocks: readonly DocxBlockSpec[], media?: Parameters<typeof buildDocx>[0]['media']): ExtractedDocument {
    return extractDocument(openDocxZip(buildDocx({ blocks: blocks.slice(), media })));
}
function paragraphBlock(runs: DocxRunSpec[], listItem?: boolean): DocxBlockSpec {
    return { kind: 'paragraph', paragraph: { runs, listItem } };
}
function kindsOf(inlines: readonly DocxInline[]): string[] {
    return inlines.map((inline) => inline.kind);
}
function catchImportError(fn: () => unknown): DocxImportError {
    let thrown: unknown;
    let threw = false;
    try {
        fn();
    }
    catch (err) {
        threw = true;
        thrown = err;
    }
    expect(threw).toBe(true);
    expect(thrown).toBeInstanceOf(DocxImportError);
    return thrown as DocxImportError;
}
describe('extractDocument — paragraph stream', () => {
    it('throws not-a-docx when word/document.xml is absent', () => {
        const buffer = packageOf([
            { name: '[Content_Types].xml', data: MINIMAL_CONTENT_TYPES_XML },
            { name: '_rels/.rels', data: PACKAGE_RELS_XML },
        ]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('not-a-docx');
    });
    it('throws not-a-docx when the root element is not w:document', () => {
        const buffer = packageOf([
            { name: '[Content_Types].xml', data: MINIMAL_CONTENT_TYPES_XML },
            { name: 'word/document.xml', data: '<?xml version="1.0"?><notWord/>' },
        ]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('not-a-docx');
    });
    it('numbers paragraphs 1-based in document-body order', () => {
        const doc = extractDocument(openDocxZip(buildSimpleDocx(['one', 'two', 'three'])));
        expect(doc.paragraphs.map((p) => p.index)).toEqual([1, 2, 3]);
        expect(doc.paragraphs.map((p) => p.text)).toEqual(['one', 'two', 'three']);
    });
    it('preserves inline order across mixed inline kinds', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'a' },
                { kind: 'break' },
                { kind: 'sym', font: 'Wingdings', charCode: 0xf0fe },
                { kind: 'omml', xml: '<m:r><m:t>x</m:t></m:r>' },
                { kind: 'image', relationshipId: 'rId10' },
                { kind: 'text', text: 'b' },
            ]),
        ]);
        expect(kindsOf(doc.paragraphs[0].inlines)).toEqual(['text', 'break', 'sym', 'omml', 'image', 'text']);
    });
    it('concatenates text, sym and breaks into paragraph text', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'A' },
                { kind: 'break' },
                { kind: 'sym', font: 'Wingdings', charCode: 0x0042 },
                { kind: 'text', text: 'C' },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('A\nBC');
    });
    it('treats w:tab and w:cr as break inlines', () => {
        const doc = extractRaw('<w:p><w:r><w:t>a</w:t><w:tab/><w:t>b</w:t><w:cr/><w:t>c</w:t></w:r></w:p>');
        expect(kindsOf(doc.paragraphs[0].inlines)).toEqual(['text', 'break', 'text', 'break', 'text']);
        expect(doc.paragraphs[0].text).toBe('a\nb\nc');
    });
    it('keeps leading and trailing spaces written with xml:space="preserve"', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'text', text: '  spaced  ' }])]);
        expect(doc.paragraphs[0].text).toBe('  spaced  ');
    });
    it('yields an empty paragraph for a paragraph with no runs', () => {
        const doc = extractRaw('<w:p/>');
        expect(doc.paragraphs).toHaveLength(1);
        expect(doc.paragraphs[0].inlines).toEqual([]);
        expect(doc.paragraphs[0].text).toBe('');
        expect(doc.paragraphs[0].allBold).toBe(false);
    });
});
describe('extractDocument — run properties', () => {
    it('reports direct w:b as bold', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'text', text: 'x', bold: true }])]);
        const inline = doc.paragraphs[0].inlines[0];
        expect(inline).toEqual({ kind: 'text', text: 'x', bold: true, font: null });
    });
    it('treats w:val="1", "true" and "on" as bold', () => {
        const doc = extractRaw('<w:p><w:r><w:rPr><w:b w:val="1"/></w:rPr><w:t>a</w:t></w:r>' +
            '<w:r><w:rPr><w:b w:val="true"/></w:rPr><w:t>b</w:t></w:r>' +
            '<w:r><w:rPr><w:b w:val="on"/></w:rPr><w:t>c</w:t></w:r></w:p>');
        expect(doc.paragraphs[0].inlines.map((i) => (i.kind === 'text' ? i.bold : null))).toEqual([true, true, true]);
    });
    it('treats w:val="0", "false" and "off" as not bold', () => {
        const doc = extractRaw('<w:p><w:r><w:rPr><w:b w:val="0"/></w:rPr><w:t>a</w:t></w:r>' +
            '<w:r><w:rPr><w:b w:val="false"/></w:rPr><w:t>b</w:t></w:r>' +
            '<w:r><w:rPr><w:b w:val="off"/></w:rPr><w:t>c</w:t></w:r></w:p>');
        expect(doc.paragraphs[0].inlines.map((i) => (i.kind === 'text' ? i.bold : null))).toEqual([false, false, false]);
        expect(doc.paragraphs[0].allBold).toBe(false);
    });
    it('reports the run font from w:rFonts/@w:ascii', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'text', text: 'x', font: 'Wingdings' }])]);
        const inline = doc.paragraphs[0].inlines[0];
        expect(inline.kind === 'text' && inline.font).toBe('Wingdings');
    });
    it('falls back to w:rFonts/@w:hAnsi when @w:ascii is absent', () => {
        const doc = extractRaw('<w:p><w:r><w:rPr><w:rFonts w:hAnsi="Symbol"/></w:rPr><w:t>x</w:t></w:r></w:p>');
        const inline = doc.paragraphs[0].inlines[0];
        expect(inline.kind === 'text' && inline.font).toBe('Symbol');
    });
    it('reports a null font when the run declares none', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'text', text: 'x' }])]);
        const inline = doc.paragraphs[0].inlines[0];
        expect(inline.kind === 'text' && inline.font).toBeNull();
    });
    it('excludes hidden (w:vanish) runs', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'visible' },
                { kind: 'text', text: 'hidden', hidden: true },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('visible');
        expect(doc.paragraphs[0].inlines).toHaveLength(1);
    });
    it('keeps a run whose w:vanish is explicitly disabled', () => {
        const doc = extractRaw('<w:p><w:r><w:rPr><w:vanish w:val="0"/></w:rPr><w:t>kept</w:t></w:r></w:p>');
        expect(doc.paragraphs[0].text).toBe('kept');
    });
    it('excludes every inline kind inside a hidden run, not just text', () => {
        const doc = extractRaw('<w:p><w:r><w:rPr><w:vanish/></w:rPr><w:sym w:font="Wingdings" w:char="F0FE"/><w:br/></w:r>' +
            '<w:r><w:t>only</w:t></w:r></w:p>');
        expect(kindsOf(doc.paragraphs[0].inlines)).toEqual(['text']);
    });
});
describe('extractDocument — allBold', () => {
    it('is true when every non-whitespace text run is bold', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'A. ', bold: true },
                { kind: 'text', text: 'answer', bold: true },
            ]),
        ]);
        expect(doc.paragraphs[0].allBold).toBe(true);
    });
    it('ignores whitespace-only runs when deciding allBold', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: '   ' },
                { kind: 'text', text: 'answer', bold: true },
            ]),
        ]);
        expect(doc.paragraphs[0].allBold).toBe(true);
    });
    it('is false when only some non-whitespace runs are bold', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'plain' },
                { kind: 'text', text: 'bold', bold: true },
            ]),
        ]);
        expect(doc.paragraphs[0].allBold).toBe(false);
    });
    it('is false for a whitespace-only paragraph even when the run is bold', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'text', text: '   ', bold: true }])]);
        expect(doc.paragraphs[0].allBold).toBe(false);
    });
});
describe('extractDocument — w:sym', () => {
    it('decodes the font and the hexadecimal character code', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'sym', font: 'Wingdings', charCode: 0xf0fe }])]);
        expect(doc.paragraphs[0].inlines[0]).toEqual({ kind: 'sym', font: 'Wingdings', charCode: 0xf0fe });
    });
    it('decodes a lower-case hexadecimal w:char', () => {
        const doc = extractRaw('<w:p><w:r><w:sym w:font="Wingdings 2" w:char="f052"/></w:r></w:p>');
        expect(doc.paragraphs[0].inlines[0]).toEqual({ kind: 'sym', font: 'Wingdings 2', charCode: 0xf052 });
    });
    it('drops a w:sym whose w:char is not valid hexadecimal', () => {
        const doc = extractRaw('<w:p><w:r><w:sym w:font="Wingdings" w:char="zz"/><w:t>x</w:t></w:r></w:p>');
        expect(kindsOf(doc.paragraphs[0].inlines)).toEqual(['text']);
    });
    it('drops a w:sym whose w:char is wider than a UTF-16 code unit', () => {
        const doc = extractRaw('<w:p><w:r><w:sym w:font="Wingdings" w:char="1F5F9"/><w:t>x</w:t></w:r></w:p>');
        expect(kindsOf(doc.paragraphs[0].inlines)).toEqual(['text']);
    });
    it('keeps the widest w:char that survives String.fromCharCode intact', () => {
        const doc = extractRaw('<w:p><w:r><w:sym w:font="Wingdings" w:char="FFFF"/></w:r></w:p>');
        expect(doc.paragraphs[0].inlines[0]).toEqual({ kind: 'sym', font: 'Wingdings', charCode: 0xffff });
    });
});
describe('extractDocument — OMML', () => {
    it('re-serializes an inline m:oMath as a standalone, namespaced, well-formed fragment', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'omml', xml: '<m:r><m:t>a&lt;b</m:t></m:r>' }])]);
        const inline = doc.paragraphs[0].inlines[0];
        expect(inline.kind).toBe('omml');
        if (inline.kind !== 'omml') {
            throw new Error('expected an omml inline');
        }
        expect(inline.display).toBe(false);
        expect(inline.xml.indexOf('<m:oMath')).toBe(0);
        expect(inline.xml).toContain('xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"');
        expect(inline.xml).toContain('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"');
        expect(inline.xml).toContain('<m:t>a&lt;b</m:t>');
        expect(XMLValidator.validate(inline.xml)).toBe(true);
    });
    it('sets display when the equation is wrapped in m:oMathPara', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'omml', xml: '<m:r><m:t>y</m:t></m:r>', display: true }])]);
        const inline = doc.paragraphs[0].inlines[0];
        expect(inline.kind === 'omml' && inline.display).toBe(true);
    });
    it('does not double-declare a namespace already present on m:oMath', () => {
        const doc = extractRaw('<w:p><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>z</m:t></m:r></m:oMath></w:p>');
        const inline = doc.paragraphs[0].inlines[0];
        if (inline.kind !== 'omml') {
            throw new Error('expected an omml inline');
        }
        expect(inline.xml.split('xmlns:m=')).toHaveLength(2);
        expect(XMLValidator.validate(inline.xml)).toBe(true);
    });
    it('handles several equations in one paragraph', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'omml', xml: '<m:r><m:t>1</m:t></m:r>' },
                { kind: 'text', text: ' and ' },
                { kind: 'omml', xml: '<m:r><m:t>2</m:t></m:r>', display: true },
            ]),
        ]);
        const inlines = doc.paragraphs[0].inlines;
        expect(kindsOf(inlines)).toEqual(['omml', 'text', 'omml']);
        expect(inlines[0].kind === 'omml' && inlines[0].xml).toContain('<m:t>1</m:t>');
        expect(inlines[2].kind === 'omml' && inlines[2].display).toBe(true);
    });
    it('contributes nothing to the paragraph text', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'x=' },
                { kind: 'omml', xml: '<m:r><m:t>1</m:t></m:r>' },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('x=');
    });
    it('rejects an equation with too many elements, which the serializer would otherwise walk whole', () => {
        const body = `<w:p><m:oMath>${'<m:r><m:t>x</m:t></m:r>'.repeat(3000)}</m:oMath></w:p>`;
        const error = catchImportError(() => extractRaw(body));
        expect(error.code).toBe('document-too-complex');
    });
    it('rejects a deeply nested equation with document-too-complex, never a RangeError', () => {
        let inner = '<m:r><m:t>x</m:t></m:r>';
        for (let i = 0; i < 5000; i++) {
            inner = `<m:d>${inner}</m:d>`;
        }
        const error = catchImportError(() => extractRaw(`<w:p><m:oMath>${inner}</m:oMath></w:p>`));
        expect(error.code).toBe('document-too-complex');
    });
});
describe('extractDocument — the supported Word visual model', () => {
    it('includes tracked insertions (w:ins)', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'kept ' },
                { kind: 'inserted', runs: [{ kind: 'text', text: 'inserted' }] },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('kept inserted');
    });
    it('excludes tracked deletions (w:del / w:delText)', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'kept' },
                { kind: 'deleted', runs: [{ kind: 'text', text: 'gone' }] },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('kept');
        expect(doc.paragraphs[0].inlines).toHaveLength(1);
    });
    it('includes the destination of a tracked move (w:moveTo) and excludes its source (w:moveFrom)', () => {
        const doc = extractRaw('<w:p><w:r><w:t>kept </w:t></w:r>' +
            '<w:moveFrom w:id="1"><w:r><w:t>source</w:t></w:r></w:moveFrom>' +
            '<w:moveTo w:id="2"><w:r><w:t>moved</w:t></w:r></w:moveTo></w:p>');
        expect(doc.paragraphs[0].text).toBe('kept moved');
    });
    it('skips a table row deleted with track changes (w:trPr/w:del)', () => {
        const doc = extractRaw('<w:tbl>' +
            '<w:tr><w:tc><w:p><w:r><w:t>kept row</w:t></w:r></w:p></w:tc></w:tr>' +
            '<w:tr><w:trPr><w:del w:id="1"/></w:trPr>' +
            '<w:tc><w:p><w:r><w:t>☑ deleted option</w:t></w:r></w:p></w:tc></w:tr>' +
            '</w:tbl>');
        expect(doc.paragraphs.map((paragraph) => paragraph.text)).toEqual(['kept row']);
    });
    it('skips a table cell deleted with track changes (w:tcPr/w:cellDel)', () => {
        const doc = extractRaw('<w:tbl><w:tr>' +
            '<w:tc><w:p><w:r><w:t>kept cell</w:t></w:r></w:p></w:tc>' +
            '<w:tc><w:tcPr><w:cellDel w:id="1"/></w:tcPr>' +
            '<w:p><w:r><w:t>☑ deleted option</w:t></w:r></w:p></w:tc>' +
            '</w:tr></w:tbl>');
        expect(doc.paragraphs.map((paragraph) => paragraph.text)).toEqual(['kept cell']);
    });
    it('joins a paragraph whose mark was deleted (w:pPr/w:rPr/w:del) to the next one', () => {
        const doc = extractRaw('<w:p><w:pPr><w:rPr><w:del w:id="1"/></w:rPr></w:pPr><w:r><w:t>Note: </w:t></w:r></w:p>' +
            '<w:p><w:r><w:t>【Q】 still one line</w:t></w:r></w:p>');
        expect(doc.paragraphs).toHaveLength(1);
        expect(doc.paragraphs[0].text).toBe('Note: 【Q】 still one line');
        expect(doc.paragraphs[0].index).toBe(1);
    });
    it('caps a long run of joined paragraphs and stays linear while doing it', () => {
        const joined = '<w:p><w:pPr><w:rPr><w:del w:id="1"/></w:rPr></w:pPr><w:r><w:t>x</w:t></w:r></w:p>';
        const started = Date.now();
        const error = catchImportError(() => extractRaw(joined.repeat(9000)));
        expect(error.code).toBe('document-too-complex');
        expect(Date.now() - started).toBeLessThan(5000);
    });
    it('keeps a trailing deleted paragraph mark as its own final paragraph', () => {
        const doc = extractRaw('<w:p><w:r><w:t>first</w:t></w:r></w:p>' +
            '<w:p><w:pPr><w:rPr><w:del w:id="1"/></w:rPr></w:pPr><w:r><w:t>last</w:t></w:r></w:p>');
        expect(doc.paragraphs.map((paragraph) => paragraph.text)).toEqual(['first', 'last']);
    });
    it('excludes a bare w:delText even without a w:del wrapper', () => {
        const doc = extractRaw('<w:p><w:r><w:t>kept</w:t><w:delText>gone</w:delText></w:r></w:p>');
        expect(doc.paragraphs[0].text).toBe('kept');
    });
    it('takes only the Choice branch of mc:AlternateContent', () => {
        const doc = extractSpec([
            paragraphBlock([
                {
                    kind: 'alternateContent',
                    choice: [{ kind: 'text', text: 'choice' }],
                    fallback: [{ kind: 'text', text: 'fallback' }],
                },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('choice');
    });
    it('falls back to mc:Fallback when there is no mc:Choice', () => {
        const doc = extractRaw('<w:p><mc:AlternateContent><mc:Fallback><w:r><w:t>fallback</w:t></w:r></mc:Fallback></mc:AlternateContent></w:p>');
        expect(doc.paragraphs[0].text).toBe('fallback');
    });
    it('traverses w:sdtContent inside a content control', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'before ' },
                { kind: 'sdt', runs: [{ kind: 'text', text: 'inside' }] },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('before inside');
    });
    it('traverses a block-level w:sdt wrapping whole paragraphs', () => {
        const doc = extractRaw('<w:sdt><w:sdtPr/><w:sdtContent><w:p><w:r><w:t>controlled</w:t></w:r></w:p></w:sdtContent></w:sdt>');
        expect(doc.paragraphs.map((p) => p.text)).toEqual(['controlled']);
    });
    it('traverses runs inside a w:hyperlink', () => {
        const doc = extractRaw('<w:p><w:hyperlink r:id="rId5"><w:r><w:t>link</w:t></w:r></w:hyperlink></w:p>');
        expect(doc.paragraphs[0].text).toBe('link');
    });
    it('flattens table paragraphs into the stream in document order', () => {
        const doc = extractSpec([
            paragraphBlock([{ kind: 'text', text: 'before' }]),
            {
                kind: 'table',
                table: {
                    rows: [
                        [[{ runs: [{ kind: 'text', text: 'r1c1' }] }], [{ runs: [{ kind: 'text', text: 'r1c2' }] }]],
                        [[{ runs: [{ kind: 'text', text: 'r2c1' }] }], [{ runs: [{ kind: 'text', text: 'r2c2' }] }]],
                    ],
                },
            },
            paragraphBlock([{ kind: 'text', text: 'after' }]),
        ]);
        expect(doc.paragraphs.map((p) => p.text)).toEqual(['before', 'r1c1', 'r1c2', 'r2c1', 'r2c2', 'after']);
        expect(doc.paragraphs.map((p) => p.index)).toEqual([1, 2, 3, 4, 5, 6]);
    });
    it('marks paragraphs carrying w:numPr as list items', () => {
        const doc = extractSpec([
            paragraphBlock([{ kind: 'text', text: 'plain' }]),
            paragraphBlock([{ kind: 'text', text: 'bullet' }], true),
        ]);
        expect(doc.paragraphs.map((p) => p.isListItem)).toEqual([false, true]);
    });
});
describe('extractDocument — images', () => {
    it('reads a DrawingML image relationship id from a:blip/@r:embed', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'image', relationshipId: 'rId42' }])]);
        expect(doc.paragraphs[0].inlines[0]).toEqual({ kind: 'image', relationshipId: 'rId42' });
    });
    it('reads a legacy VML image relationship id from v:imagedata/@r:id', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'imageVml', relationshipId: 'rId7' }])]);
        expect(doc.paragraphs[0].inlines[0]).toEqual({ kind: 'image', relationshipId: 'rId7' });
    });
    it('produces one image inline per drawing even when the drawing nests several blips', () => {
        const doc = extractRaw('<w:p><w:r><w:drawing><wp:inline><a:graphic><a:graphicData><pic:pic><pic:blipFill>' +
            '<a:blip r:embed="rId3"><a:duotone><a:blip r:embed="rId4"/></a:duotone></a:blip>' +
            '</pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');
        expect(doc.paragraphs[0].inlines).toEqual([{ kind: 'image', relationshipId: 'rId3' }]);
    });
    it('ignores a drawing that carries no relationship reference', () => {
        const doc = extractRaw('<w:p><w:r><w:drawing><wp:inline/></w:drawing><w:t>x</w:t></w:r></w:p>');
        expect(kindsOf(doc.paragraphs[0].inlines)).toEqual(['text']);
    });
    it('contributes nothing to the paragraph text', () => {
        const doc = extractSpec([
            paragraphBlock([
                { kind: 'text', text: 'see ' },
                { kind: 'image', relationshipId: 'rId42' },
            ]),
        ]);
        expect(doc.paragraphs[0].text).toBe('see ');
    });
});
function relsXml(relationships: string): string {
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        relationships +
        '</Relationships>');
}
function imageRel(id: string, target: string, external?: boolean): string {
    const mode = external ? ' TargetMode="External"' : '';
    return (`<Relationship Id="${id}" ` +
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" ' +
        `Target="${target}"${mode}/>`);
}
describe('extractDocument — relationships', () => {
    it('tolerates a missing word/_rels/document.xml.rels', () => {
        const doc = extractRaw('<w:p><w:r><w:t>x</w:t></w:r></w:p>');
        expect(doc.relationships.size).toBe(0);
    });
    it('drops a relationship whose target is absurdly long', () => {
        const target = `https://example.com/${'a'.repeat(4096)}`;
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', target, true)) },
        ]);
        expect(doc.relationships.has('rId1')).toBe(false);
    });
    it('resolves a plain relative target against the word/ base', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', 'media/image1.png')) },
            { name: 'word/media/image1.png', data: PNG_BYTES },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'word/media/image1.png', external: false });
    });
    it('falls back to the verbatim target when no percent-decoded part exists', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', 'media/my%20image.png')) },
            { name: 'word/media/my%20image.png', data: PNG_BYTES },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'word/media/my%20image.png', external: false });
    });
    it('percent-decodes a target exactly once', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', 'media/my%20image.png')) },
            { name: 'word/media/my image.png', data: PNG_BYTES },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'word/media/my image.png', external: false });
    });
    it('does not decode a percent sequence twice', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', 'media/a%2520b.png')) },
            { name: 'word/media/a%20b.png', data: PNG_BYTES },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'word/media/a%20b.png', external: false });
    });
    it('resolves an absolute target against the package root', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', '/word/media/abs.png')) },
            { name: 'word/media/abs.png', data: PNG_BYTES },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'word/media/abs.png', external: false });
    });
    it('normalises . and .. segments that stay inside the package', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', './../word/./media/rel.png')) },
            { name: 'word/media/rel.png', data: PNG_BYTES },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'word/media/rel.png', external: false });
    });
    it('strips a #fragment and a ?query before resolving', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', 'media/frag.png?v=2#page1')) },
            { name: 'word/media/frag.png', data: PNG_BYTES },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'word/media/frag.png', external: false });
    });
    it('does not record a target that escapes the package root', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', '../../../etc/passwd')) },
        ]);
        expect(doc.relationships.has('rId1')).toBe(false);
    });
    it('does not record a target whose part is absent from the archive', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', 'media/missing.png')) },
        ]);
        expect(doc.relationships.has('rId1')).toBe(false);
    });
    it('does not record a target with a malformed percent sequence, and does not throw', () => {
        const doc = extractRaw('<w:p/>', [
            { name: 'word/_rels/document.xml.rels', data: relsXml(imageRel('rId1', 'media/%zz.png')) },
        ]);
        expect(doc.relationships.has('rId1')).toBe(false);
    });
    it('records an external target verbatim with external: true', () => {
        const doc = extractRaw('<w:p/>', [
            {
                name: 'word/_rels/document.xml.rels',
                data: relsXml(imageRel('rId1', 'https://example.com/a%20b.png', true)),
            },
        ]);
        expect(doc.relationships.get('rId1')).toEqual({ partName: 'https://example.com/a%20b.png', external: true });
    });
    it('throws not-a-docx on a duplicate relationship Id', () => {
        const buffer = rawDocx('<w:p/>', [
            {
                name: 'word/_rels/document.xml.rels',
                data: relsXml(imageRel('rId1', 'media/a.png') + imageRel('rId1', 'media/b.png')),
            },
            { name: 'word/media/a.png', data: PNG_BYTES },
            { name: 'word/media/b.png', data: PNG_BYTES },
        ]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('not-a-docx');
    });
    it('detects a duplicate Id even when neither target resolves', () => {
        const buffer = rawDocx('<w:p/>', [
            {
                name: 'word/_rels/document.xml.rels',
                data: relsXml(imageRel('rId1', '../escape.png') + imageRel('rId1', '../escape2.png')),
            },
        ]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('not-a-docx');
    });
    it('detects a duplicate Id of "__proto__", which a plain-object seen-set would swallow', () => {
        const buffer = rawDocx('<w:p/>', [
            {
                name: 'word/_rels/document.xml.rels',
                data: relsXml(imageRel('__proto__', 'media/a.png') + imageRel('__proto__', 'media/b.png')),
            },
            { name: 'word/media/a.png', data: PNG_BYTES },
            { name: 'word/media/b.png', data: PNG_BYTES },
        ]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('not-a-docx');
    });
    it('resolves the relationships written by the docx writer', () => {
        const doc = extractSpec([paragraphBlock([{ kind: 'image', relationshipId: 'rId10' }])], [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }]);
        expect(doc.relationships.get('rId10')).toEqual({ partName: 'word/media/image1.png', external: false });
    });
});
describe('extractDocument — content types', () => {
    const contentTypesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="PNG" ContentType="image/png"/>' +
        '<Default Extension="dat" ContentType="application/octet-stream"/>' +
        '<Override PartName="/word/media/special.dat" ContentType="image/x-special"/>' +
        '</Types>';
    function docWithContentTypes(): ExtractedDocument {
        const buffer = packageOf([
            { name: '[Content_Types].xml', data: contentTypesXml },
            { name: 'word/document.xml', data: documentXml('<w:p/>') },
        ]);
        return extractDocument(openDocxZip(buffer));
    }
    it('matches a Default extension case-insensitively', () => {
        expect(docWithContentTypes().contentTypeFor('word/media/photo.png')).toBe('image/png');
        expect(docWithContentTypes().contentTypeFor('word/media/PHOTO.PNG')).toBe('image/png');
    });
    it('lets an Override win over a Default', () => {
        expect(docWithContentTypes().contentTypeFor('word/media/special.dat')).toBe('image/x-special');
        expect(docWithContentTypes().contentTypeFor('word/media/plain.dat')).toBe('application/octet-stream');
    });
    it('accepts a part name with or without the OPC leading slash', () => {
        expect(docWithContentTypes().contentTypeFor('/word/media/special.dat')).toBe('image/x-special');
    });
    it('falls back to application/octet-stream for an unknown extension', () => {
        expect(docWithContentTypes().contentTypeFor('word/media/mystery.zzz')).toBe('application/octet-stream');
        expect(docWithContentTypes().contentTypeFor('word/media/noextension')).toBe('application/octet-stream');
    });
    it('records an Override and a Default named after an Object.prototype key', () => {
        const buffer = packageOf([
            {
                name: '[Content_Types].xml',
                data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
                    '<Default Extension="__proto__" ContentType="image/x-proto-default"/>' +
                    '<Override PartName="/__proto__" ContentType="image/x-proto-override"/>' +
                    '</Types>',
            },
            { name: 'word/document.xml', data: documentXml('<w:p/>') },
        ]);
        const doc = extractDocument(openDocxZip(buffer));
        expect(doc.contentTypeFor('__proto__')).toBe('image/x-proto-override');
        expect(doc.contentTypeFor('word/media/photo.__proto__')).toBe('image/x-proto-default');
    });
    it('tolerates a missing [Content_Types].xml', () => {
        const buffer = packageOf([{ name: 'word/document.xml', data: documentXml('<w:p/>') }]);
        const doc = extractDocument(openDocxZip(buffer));
        expect(doc.contentTypeFor('word/media/photo.png')).toBe('application/octet-stream');
    });
});
describe('extractDocument — complexity caps', () => {
    function paragraphTexts(count: number): string[] {
        const texts: string[] = [];
        for (let i = 0; i < count; i++) {
            texts.push(`p${i}`);
        }
        return texts;
    }
    it('accepts exactly MAX_PARAGRAPHS paragraphs', () => {
        const doc = extractDocument(openDocxZip(buildSimpleDocx(paragraphTexts(MAX_PARAGRAPHS))));
        expect(doc.paragraphs).toHaveLength(MAX_PARAGRAPHS);
    });
    it('throws document-too-complex beyond MAX_PARAGRAPHS paragraphs', () => {
        const buffer = buildSimpleDocx(paragraphTexts(MAX_PARAGRAPHS + 1));
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('document-too-complex');
    });
    function runsOf(count: number): DocxRunSpec[] {
        const runs: DocxRunSpec[] = [];
        for (let i = 0; i < count; i++) {
            runs.push({ kind: 'text', text: 'x' });
        }
        return runs;
    }
    it('accepts exactly MAX_INLINES_PER_PARAGRAPH inlines in one paragraph', () => {
        const doc = extractSpec([paragraphBlock(runsOf(MAX_INLINES_PER_PARAGRAPH))]);
        expect(doc.paragraphs[0].inlines).toHaveLength(MAX_INLINES_PER_PARAGRAPH);
    });
    it('throws document-too-complex beyond MAX_INLINES_PER_PARAGRAPH inlines in one paragraph', () => {
        const buffer = buildDocx({ blocks: [paragraphBlock(runsOf(MAX_INLINES_PER_PARAGRAPH + 1))] });
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('document-too-complex');
    });
    it('throws document-too-complex on pathologically deep element nesting', () => {
        const depth = 5000;
        let body = '<w:p><w:r><w:t>x</w:t></w:r></w:p>';
        for (let i = 0; i < depth; i++) {
            body = `<w:sdt><w:sdtContent>${body}</w:sdtContent></w:sdt>`;
        }
        const error = catchImportError(() => extractRaw(body));
        expect(error.code).toBe('document-too-complex');
    });
});
describe('extractDocument — malformed parts', () => {
    it('surfaces a malformed word/document.xml as xml-malformed', () => {
        const buffer = packageOf([{ name: 'word/document.xml', data: '<w:document><w:body></w:document>' }]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('xml-malformed');
    });
    it('surfaces a DOCTYPE in word/document.xml as xml-doctype-rejected', () => {
        const buffer = packageOf([
            { name: 'word/document.xml', data: '<!DOCTYPE w:document><w:document><w:body/></w:document>' },
        ]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('xml-doctype-rejected');
    });
    it('surfaces a malformed relationships part as xml-malformed', () => {
        const buffer = rawDocx('<w:p/>', [{ name: 'word/_rels/document.xml.rels', data: '<Relationships>' }]);
        const error = catchImportError(() => extractDocument(openDocxZip(buffer)));
        expect(error.code).toBe('xml-malformed');
    });
});
