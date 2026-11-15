import { writeZip, type ZipEntryInput } from './zip-writer';
export type DocxRunSpec = {
    kind: 'text';
    text: string;
    bold?: boolean;
    font?: string;
    hidden?: boolean;
} | {
    kind: 'sym';
    font: string;
    charCode: number;
} | {
    kind: 'omml';
    xml: string;
    display?: boolean;
} | {
    kind: 'image';
    relationshipId: string;
} | {
    kind: 'imageVml';
    relationshipId: string;
} | {
    kind: 'break';
} | {
    kind: 'inserted';
    runs: DocxRunSpec[];
} | {
    kind: 'deleted';
    runs: DocxRunSpec[];
} | {
    kind: 'alternateContent';
    choice: DocxRunSpec[];
    fallback: DocxRunSpec[];
} | {
    kind: 'sdt';
    runs: DocxRunSpec[];
};
export interface DocxParagraphSpec {
    runs: DocxRunSpec[];
    listItem?: boolean;
}
export interface DocxTableSpec {
    rows: DocxParagraphSpec[][][];
}
export type DocxBlockSpec = {
    kind: 'paragraph';
    paragraph: DocxParagraphSpec;
} | {
    kind: 'table';
    table: DocxTableSpec;
};
export interface DocxMediaSpec {
    relationshipId: string;
    target: string;
    data: Buffer;
    external?: boolean;
}
export interface DocxPackageSpec {
    blocks: DocxBlockSpec[];
    media?: DocxMediaSpec[];
    extraParts?: {
        name: string;
        data: Buffer;
    }[];
}
function escapeXml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const LEADING_OR_TRAILING_WHITESPACE = /^\s|\s$/;
function needsPreserveSpace(text: string): boolean {
    return LEADING_OR_TRAILING_WHITESPACE.test(text);
}
interface RunRenderContext {
    inDelete: boolean;
}
function renderRunProperties(opts: {
    bold?: boolean;
    font?: string;
    hidden?: boolean;
}): string {
    const parts: string[] = [];
    if (opts.hidden) {
        parts.push('<w:vanish/>');
    }
    if (opts.bold) {
        parts.push('<w:b/>');
    }
    if (opts.font) {
        const fontName = escapeXml(opts.font);
        parts.push(`<w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:cs="${fontName}"/>`);
    }
    return parts.length === 0 ? '' : `<w:rPr>${parts.join('')}</w:rPr>`;
}
function renderTextRun(run: Extract<DocxRunSpec, {
    kind: 'text';
}>, ctx: RunRenderContext): string {
    const rPr = renderRunProperties({ bold: run.bold, font: run.font, hidden: run.hidden });
    const tag = ctx.inDelete ? 'w:delText' : 'w:t';
    const preserve = needsPreserveSpace(run.text) ? ' xml:space="preserve"' : '';
    return `<w:r>${rPr}<${tag}${preserve}>${escapeXml(run.text)}</${tag}></w:r>`;
}
function renderSymRun(run: Extract<DocxRunSpec, {
    kind: 'sym';
}>): string {
    const hex = run.charCode.toString(16).toUpperCase().padStart(4, '0');
    return `<w:r><w:sym w:font="${escapeXml(run.font)}" w:char="${hex}"/></w:r>`;
}
function renderOmmlRun(run: Extract<DocxRunSpec, {
    kind: 'omml';
}>): string {
    const math = `<m:oMath>${run.xml}</m:oMath>`;
    return run.display ? `<m:oMathPara>${math}</m:oMathPara>` : math;
}
function renderImageRun(run: Extract<DocxRunSpec, {
    kind: 'image';
}>): string {
    const rId = escapeXml(run.relationshipId);
    return ('<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
        '<wp:extent cx="914400" cy="914400"/>' +
        '<wp:docPr id="1" name="Picture"/>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Picture"/><pic:cNvPicPr/></pic:nvPicPr>' +
        `<pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="914400"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
        '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>');
}
function renderImageVmlRun(run: Extract<DocxRunSpec, {
    kind: 'imageVml';
}>): string {
    const rId = escapeXml(run.relationshipId);
    return `<w:r><w:pict><v:shape><v:imagedata r:id="${rId}"/></v:shape></w:pict></w:r>`;
}
function renderBreakRun(): string {
    return '<w:r><w:br/></w:r>';
}
function renderInsertedRun(run: Extract<DocxRunSpec, {
    kind: 'inserted';
}>, ctx: RunRenderContext): string {
    const inner = renderRuns(run.runs, ctx);
    return `<w:ins w:id="1" w:author="docx-writer" w:date="1980-01-01T00:00:00Z">${inner}</w:ins>`;
}
function renderDeletedRun(run: Extract<DocxRunSpec, {
    kind: 'deleted';
}>, ctx: RunRenderContext): string {
    const inner = renderRuns(run.runs, { ...ctx, inDelete: true });
    return `<w:del w:id="1" w:author="docx-writer" w:date="1980-01-01T00:00:00Z">${inner}</w:del>`;
}
function renderAlternateContentRun(run: Extract<DocxRunSpec, {
    kind: 'alternateContent';
}>, ctx: RunRenderContext): string {
    const choice = renderRuns(run.choice, ctx);
    const fallback = renderRuns(run.fallback, ctx);
    return `<mc:AlternateContent><mc:Choice Requires="wps">${choice}</mc:Choice><mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`;
}
function renderSdtRun(run: Extract<DocxRunSpec, {
    kind: 'sdt';
}>, ctx: RunRenderContext): string {
    const inner = renderRuns(run.runs, ctx);
    return `<w:sdt><w:sdtPr/><w:sdtContent>${inner}</w:sdtContent></w:sdt>`;
}
function renderRun(run: DocxRunSpec, ctx: RunRenderContext): string {
    switch (run.kind) {
        case 'text':
            return renderTextRun(run, ctx);
        case 'sym':
            return renderSymRun(run);
        case 'omml':
            return renderOmmlRun(run);
        case 'image':
            return renderImageRun(run);
        case 'imageVml':
            return renderImageVmlRun(run);
        case 'break':
            return renderBreakRun();
        case 'inserted':
            return renderInsertedRun(run, ctx);
        case 'deleted':
            return renderDeletedRun(run, ctx);
        case 'alternateContent':
            return renderAlternateContentRun(run, ctx);
        case 'sdt':
            return renderSdtRun(run, ctx);
        default: {
            const exhaustiveCheck: never = run;
            throw new Error(`docx-writer: unknown run kind ${JSON.stringify(exhaustiveCheck)}`);
        }
    }
}
function renderRuns(runs: readonly DocxRunSpec[], ctx: RunRenderContext): string {
    return runs.map((run) => renderRun(run, ctx)).join('');
}
function renderParagraph(paragraph: DocxParagraphSpec): string {
    const numPr = paragraph.listItem ? '<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>' : '';
    const runsXml = renderRuns(paragraph.runs, { inDelete: false });
    return `<w:p>${numPr}${runsXml}</w:p>`;
}
function renderTable(table: DocxTableSpec): string {
    const rowsXml = table.rows
        .map((row) => {
        const cellsXml = row
            .map((cellParagraphs) => {
            const paragraphsXml = cellParagraphs.map(renderParagraph).join('');
            return `<w:tc><w:tcPr/>${paragraphsXml}</w:tc>`;
        })
            .join('');
        return `<w:tr>${cellsXml}</w:tr>`;
    })
        .join('');
    return `<w:tbl><w:tblPr/>${rowsXml}</w:tbl>`;
}
function renderBlock(block: DocxBlockSpec): string {
    return block.kind === 'paragraph' ? renderParagraph(block.paragraph) : renderTable(block.table);
}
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
function buildDocumentXml(blocks: readonly DocxBlockSpec[]): string {
    const bodyXml = blocks.map(renderBlock).join('') + '<w:sectPr/>';
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        `<w:document ${DOCUMENT_NAMESPACES}>` +
        `<w:body>${bodyXml}</w:body>` +
        '</w:document>');
}
const PACKAGE_RELS_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rIdOfficeDocument" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rIdCoreProps" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rIdExtendedProps" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
    '</Relationships>';
const STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults/></w:styles>';
const CORE_PROPS_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dc:title>Online Test Import</dc:title>' +
    '</cp:coreProperties>';
const APP_PROPS_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
    '<Application>edbright-docx-writer</Application>' +
    '</Properties>';
const NUMBERING_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:abstractNum w:abstractNumId="0">' +
    '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/>' +
    '<w:lvlJc w:val="left"/></w:lvl>' +
    '</w:abstractNum>' +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
    '</w:numbering>';
const NUMBERING_PART_NAME = '/word/numbering.xml';
const NUMBERING_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml';
const MAIN_DOCUMENT_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const PART_CONTENT_TYPE_OVERRIDES: readonly {
    partName: string;
    contentType: string;
}[] = [
    { partName: '/word/document.xml', contentType: MAIN_DOCUMENT_CONTENT_TYPE },
    {
        partName: '/word/styles.xml',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml',
    },
    { partName: '/docProps/core.xml', contentType: 'application/vnd.openxmlformats-package.core-properties+xml' },
    {
        partName: '/docProps/app.xml',
        contentType: 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
    },
];
const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    bmp: 'image/bmp',
    emf: 'image/x-emf',
    wmf: 'image/x-wmf',
};
function contentTypeForExtension(ext: string): string {
    return CONTENT_TYPE_BY_EXTENSION[ext.toLowerCase()] ?? 'application/octet-stream';
}
function extensionOf(target: string): string {
    const match = /\.([A-Za-z0-9]+)$/.exec(target);
    return match ? match[1] : '';
}
function buildContentTypesXml(mediaExtensions: readonly string[], withNumbering: boolean): string {
    const defaults = [
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
        '<Default Extension="xml" ContentType="application/xml"/>',
        ...mediaExtensions.map((ext) => `<Default Extension="${escapeXml(ext)}" ContentType="${contentTypeForExtension(ext)}"/>`),
    ].join('');
    const parts = withNumbering
        ? [...PART_CONTENT_TYPE_OVERRIDES, { partName: NUMBERING_PART_NAME, contentType: NUMBERING_CONTENT_TYPE }]
        : PART_CONTENT_TYPE_OVERRIDES;
    const overrides = parts
        .map((part) => `<Override PartName="${part.partName}" ContentType="${part.contentType}"/>`)
        .join('');
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        defaults +
        overrides +
        '</Types>');
}
function buildDocumentRelsXml(media: readonly DocxMediaSpec[], withNumbering: boolean): string {
    const stylesRel = '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
    const numberingRel = withNumbering
        ? '<Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
        : '';
    const mediaRels = media
        .map((m) => {
        const externalAttr = m.external ? ' TargetMode="External"' : '';
        return (`<Relationship Id="${escapeXml(m.relationshipId)}" ` +
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" ' +
            `Target="${escapeXml(m.target)}"${externalAttr}/>`);
    })
        .join('');
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        stylesRel +
        numberingRel +
        mediaRels +
        '</Relationships>');
}
export function buildDocx(spec: DocxPackageSpec): Buffer {
    const media = spec.media ?? [];
    const internalMedia = media.filter((m) => !m.external);
    const mediaExtensions = Array.from(new Set(internalMedia.map((m) => extensionOf(m.target)))).filter((ext) => ext.length > 0);
    const hasListItem = spec.blocks.some((block) => block.kind === 'paragraph' && block.paragraph.listItem === true);
    const documentXml = buildDocumentXml(spec.blocks);
    const contentTypesXml = buildContentTypesXml(mediaExtensions, hasListItem);
    const documentRelsXml = buildDocumentRelsXml(media, hasListItem);
    const entries: ZipEntryInput[] = [
        { name: '[Content_Types].xml', data: Buffer.from(contentTypesXml, 'utf8') },
        { name: '_rels/.rels', data: Buffer.from(PACKAGE_RELS_XML, 'utf8') },
        { name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') },
        { name: 'word/_rels/document.xml.rels', data: Buffer.from(documentRelsXml, 'utf8') },
        { name: 'word/styles.xml', data: Buffer.from(STYLES_XML, 'utf8') },
        { name: 'docProps/core.xml', data: Buffer.from(CORE_PROPS_XML, 'utf8') },
        { name: 'docProps/app.xml', data: Buffer.from(APP_PROPS_XML, 'utf8') },
    ];
    if (hasListItem) {
        entries.push({ name: 'word/numbering.xml', data: Buffer.from(NUMBERING_XML, 'utf8') });
    }
    for (const m of internalMedia) {
        entries.push({ name: `word/${m.target}`, data: m.data });
    }
    for (const extra of spec.extraParts ?? []) {
        entries.push({ name: extra.name, data: extra.data });
    }
    return writeZip(entries);
}
export function buildSimpleDocx(paragraphs: readonly string[]): Buffer {
    const blocks: DocxBlockSpec[] = paragraphs.map((text) => ({
        kind: 'paragraph',
        paragraph: { runs: [{ kind: 'text', text }] },
    }));
    return buildDocx({ blocks });
}
