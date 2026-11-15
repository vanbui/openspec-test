import { DocxImportError, MAX_FORMULAS, MAX_INLINES_PER_PARAGRAPH, MAX_PARAGRAPHS } from './types';
import { ATTRIBUTE_BAG_KEY, attrsOf, childrenOf, findChild, nodesOf, parseXmlPart, serializeXmlNodes, tagNameOf, textOf, type XmlNode, } from './xml';
import type { ZipArchive } from './zip-reader';
export type DocxInline = {
    kind: 'text';
    text: string;
    bold: boolean;
    font: string | null;
} | {
    kind: 'sym';
    font: string;
    charCode: number;
} | {
    kind: 'omml';
    xml: string;
    display: boolean;
} | {
    kind: 'image';
    relationshipId: string;
} | {
    kind: 'break';
};
export interface DocxParagraph {
    index: number;
    inlines: DocxInline[];
    text: string;
    allBold: boolean;
    isListItem: boolean;
}
export interface DocxRelationship {
    partName: string;
    external: boolean;
}
export interface ExtractedDocument {
    paragraphs: DocxParagraph[];
    relationships: Map<string, DocxRelationship>;
    contentTypeFor(partName: string): string;
}
const DOCUMENT_PART = 'word/document.xml';
const RELATIONSHIPS_PART = 'word/_rels/document.xml.rels';
const CONTENT_TYPES_PART = '[Content_Types].xml';
const RELATIONSHIP_BASE = 'word';
const MATH_NAMESPACE_ATTRIBUTE = '@_xmlns:m';
const MATH_NAMESPACE = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const WORDPROCESSING_NAMESPACE_ATTRIBUTE = '@_xmlns:w';
const WORDPROCESSING_NAMESPACE = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DEFAULT_CONTENT_TYPE = 'application/octet-stream';
const MAX_RELATIONSHIP_TARGET_CHARS = 2048;
const MAX_CONTENT_TYPE_CHARS = 256;
const MAX_ELEMENT_DEPTH = 256;
const MAX_OMML_ELEMENTS = 5000;
const BLOCK_CONTAINER_TAGS = new Set<string>(['w:tbl', 'w:tr', 'w:tc', 'w:sdt', 'w:sdtContent']);
const INLINE_CONTAINER_TAGS = new Set<string>([
    'w:hyperlink',
    'w:ins',
    'w:moveTo',
    'w:sdt',
    'w:sdtContent',
    'w:smartTag',
    'w:bdo',
    'w:dir',
]);
const BREAK_TAGS = new Set<string>(['w:br', 'w:tab', 'w:cr']);
const HEX_PATTERN = /^[0-9A-Fa-f]{1,8}$/;
export function extractDocument(zip: ZipArchive): ExtractedDocument {
    if (!zip.has(DOCUMENT_PART)) {
        throw new DocxImportError('not-a-docx', `The package has no ${DOCUMENT_PART} part`);
    }
    const parsed = parseXmlPart(zip.read(DOCUMENT_PART), DOCUMENT_PART);
    const documentRoot = rootElementOf(parsed, 'w:document');
    if (documentRoot === null) {
        throw new DocxImportError('not-a-docx', `${DOCUMENT_PART} has no <w:document> root element`);
    }
    const paragraphs: DocxParagraph[] = [];
    const body = findChild(documentRoot, 'w:body');
    if (body !== null) {
        const budget: ExtractBudget = { formulas: 0, pending: [] };
        collectParagraphs(childrenOf(body), paragraphs, 1, budget);
        if (budget.pending.length > 0) {
            pushParagraph(paragraphs, budget.pending, false);
        }
    }
    const relationships = readRelationships(zip);
    const contentTypes = readContentTypes(zip);
    return {
        paragraphs,
        relationships,
        contentTypeFor: (partName: string) => lookupContentType(contentTypes, partName),
    };
}
interface ExtractBudget {
    formulas: number;
    pending: DocxInline[];
}
function collectParagraphs(nodes: readonly XmlNode[], out: DocxParagraph[], depth: number, budget: ExtractBudget): void {
    guardDepth(depth);
    for (const node of nodes) {
        const tag = tagNameOf(node);
        if (tag === null) {
            continue;
        }
        if (tag === 'w:p') {
            appendParagraph(node, out, budget);
            continue;
        }
        if ((tag === 'w:tr' && isDeletedRow(node)) || (tag === 'w:tc' && isDeletedCell(node))) {
            continue;
        }
        if (BLOCK_CONTAINER_TAGS.has(tag)) {
            collectParagraphs(childrenOf(node), out, depth + 1, budget);
            continue;
        }
        if (tag === 'mc:AlternateContent') {
            collectParagraphs(alternateContentBranch(node), out, depth + 1, budget);
        }
    }
}
function appendParagraph(node: XmlNode, out: DocxParagraph[], budget: ExtractBudget): void {
    if (out.length >= MAX_PARAGRAPHS) {
        throw new DocxImportError('document-too-complex', `The document has more than ${MAX_PARAGRAPHS} paragraphs`);
    }
    const inlines: DocxInline[] = [];
    collectInlines(childrenOf(node), inlines, 1);
    for (const inline of inlines) {
        if (inline.kind === 'omml') {
            budget.formulas += 1;
        }
    }
    if (budget.formulas > MAX_FORMULAS) {
        throw new DocxImportError('document-too-complex', `The document has more than ${MAX_FORMULAS} equations`);
    }
    const paragraphProperties = findChild(node, 'w:pPr');
    if (isDeletedParagraphMark(paragraphProperties)) {
        appendPending(budget, inlines);
        return;
    }
    let merged = inlines;
    if (budget.pending.length > 0) {
        appendPending(budget, inlines);
        merged = budget.pending;
    }
    budget.pending = [];
    pushParagraph(out, merged, findChild(paragraphProperties, 'w:numPr') !== null);
}
function appendPending(budget: ExtractBudget, inlines: readonly DocxInline[]): void {
    if (budget.pending.length + inlines.length > MAX_INLINES_PER_PARAGRAPH) {
        throw new DocxImportError('document-too-complex', `A paragraph has more than ${MAX_INLINES_PER_PARAGRAPH} inline runs`);
    }
    for (const inline of inlines) {
        budget.pending.push(inline);
    }
}
function pushParagraph(out: DocxParagraph[], inlines: DocxInline[], isListItem: boolean): void {
    out.push({
        index: out.length + 1,
        inlines,
        text: textOfInlines(inlines),
        allBold: computeAllBold(inlines),
        isListItem,
    });
}
function isDeletedRow(node: XmlNode): boolean {
    const properties = findChild(node, 'w:trPr');
    return findChild(properties, 'w:del') !== null || findChild(properties, 'w:moveFrom') !== null;
}
function isDeletedCell(node: XmlNode): boolean {
    return findChild(findChild(node, 'w:tcPr'), 'w:cellDel') !== null;
}
function isDeletedParagraphMark(paragraphProperties: XmlNode | null): boolean {
    return findChild(findChild(paragraphProperties, 'w:rPr'), 'w:del') !== null;
}
function alternateContentBranch(node: XmlNode): XmlNode[] {
    const choice = findChild(node, 'mc:Choice');
    return childrenOf(choice !== null ? choice : findChild(node, 'mc:Fallback'));
}
function collectInlines(nodes: readonly XmlNode[], out: DocxInline[], depth: number): void {
    guardDepth(depth);
    for (const node of nodes) {
        const tag = tagNameOf(node);
        if (tag === null) {
            continue;
        }
        if (tag === 'w:r') {
            collectRun(node, out, depth + 1);
            continue;
        }
        if (tag === 'w:del' || tag === 'w:moveFrom') {
            continue;
        }
        if (INLINE_CONTAINER_TAGS.has(tag)) {
            collectInlines(childrenOf(node), out, depth + 1);
            continue;
        }
        if (tag === 'mc:AlternateContent') {
            collectInlines(alternateContentBranch(node), out, depth + 1);
            continue;
        }
        if (tag === 'm:oMathPara') {
            for (const child of childrenOf(node)) {
                if (tagNameOf(child) === 'm:oMath') {
                    pushInline(out, ommlInline(child, true));
                }
            }
            continue;
        }
        if (tag === 'm:oMath') {
            pushInline(out, ommlInline(node, false));
        }
    }
}
interface RunProperties {
    bold: boolean;
    font: string | null;
}
function collectRun(node: XmlNode, out: DocxInline[], depth: number): void {
    const rPr = findChild(node, 'w:rPr');
    if (isOnOffEnabled(rPr, 'w:vanish')) {
        return;
    }
    const properties: RunProperties = { bold: isOnOffEnabled(rPr, 'w:b'), font: fontOf(rPr) };
    collectRunContent(childrenOf(node), out, properties, depth + 1);
}
function collectRunContent(nodes: readonly XmlNode[], out: DocxInline[], properties: RunProperties, depth: number): void {
    guardDepth(depth);
    for (const node of nodes) {
        const tag = tagNameOf(node);
        if (tag === null || tag === 'w:rPr' || tag === 'w:delText') {
            continue;
        }
        if (tag === 'w:t') {
            const text = textOf(node);
            if (text.length > 0) {
                pushInline(out, { kind: 'text', text, bold: properties.bold, font: properties.font });
            }
            continue;
        }
        if (BREAK_TAGS.has(tag)) {
            pushInline(out, { kind: 'break' });
            continue;
        }
        if (tag === 'w:sym') {
            const symbol = symInline(node);
            if (symbol !== null) {
                pushInline(out, symbol);
            }
            continue;
        }
        if (tag === 'w:drawing') {
            const relationshipId = findDescendantAttribute(node, 'a:blip', '@_r:embed', depth + 1);
            if (relationshipId !== null) {
                pushInline(out, { kind: 'image', relationshipId });
            }
            continue;
        }
        if (tag === 'w:pict' || tag === 'w:object') {
            const relationshipId = findDescendantAttribute(node, 'v:imagedata', '@_r:id', depth + 1);
            if (relationshipId !== null) {
                pushInline(out, { kind: 'image', relationshipId });
            }
            continue;
        }
        if (tag === 'mc:AlternateContent') {
            collectRunContent(alternateContentBranch(node), out, properties, depth + 1);
        }
    }
}
function pushInline(out: DocxInline[], inline: DocxInline): void {
    if (out.length >= MAX_INLINES_PER_PARAGRAPH) {
        throw new DocxImportError('document-too-complex', `A paragraph has more than ${MAX_INLINES_PER_PARAGRAPH} inline runs`);
    }
    out.push(inline);
}
function symInline(node: XmlNode): DocxInline | null {
    const attrs = attrsOf(node);
    const rawChar = attrs['@_w:char'];
    if (typeof rawChar !== 'string' || !HEX_PATTERN.test(rawChar)) {
        return null;
    }
    const charCode = parseInt(rawChar, 16);
    if (!isFinite(charCode) || charCode > 0xffff) {
        return null;
    }
    const font = attrs['@_w:font'];
    return { kind: 'sym', font: typeof font === 'string' ? font : '', charCode };
}
function ommlInline(node: XmlNode, display: boolean): DocxInline {
    assertOmmlComplexity(node);
    const attributes: Record<string, string> = { ...attrsOf(node) };
    if (attributes[MATH_NAMESPACE_ATTRIBUTE] === undefined) {
        attributes[MATH_NAMESPACE_ATTRIBUTE] = MATH_NAMESPACE;
    }
    if (attributes[WORDPROCESSING_NAMESPACE_ATTRIBUTE] === undefined) {
        attributes[WORDPROCESSING_NAMESPACE_ATTRIBUTE] = WORDPROCESSING_NAMESPACE;
    }
    const element: XmlNode = { 'm:oMath': childrenOf(node) };
    element[ATTRIBUTE_BAG_KEY] = attributes;
    let xml: string;
    try {
        xml = serializeXmlNodes([element]);
    }
    catch (err) {
        throw new DocxImportError('document-too-complex', 'An equation could not be serialized');
    }
    return { kind: 'omml', xml, display };
}
function assertOmmlComplexity(root: XmlNode): void {
    const stack: {
        node: XmlNode;
        depth: number;
    }[] = [{ node: root, depth: 1 }];
    let elements = 0;
    while (stack.length > 0) {
        const current = stack.pop()!;
        guardDepth(current.depth);
        elements++;
        if (elements > MAX_OMML_ELEMENTS) {
            throw new DocxImportError('document-too-complex', `An equation contains more than ${MAX_OMML_ELEMENTS} elements`);
        }
        const children = childrenOf(current.node);
        for (let i = children.length - 1; i >= 0; i--) {
            stack.push({ node: children[i], depth: current.depth + 1 });
        }
    }
}
function isOnOffEnabled(rPr: XmlNode | null, tag: string): boolean {
    const element = findChild(rPr, tag);
    if (element === null) {
        return false;
    }
    const value = attrsOf(element)['@_w:val'];
    if (typeof value !== 'string') {
        return true;
    }
    const normalized = value.trim().toLowerCase();
    return normalized !== '0' && normalized !== 'false' && normalized !== 'off';
}
function fontOf(rPr: XmlNode | null): string | null {
    const rFonts = findChild(rPr, 'w:rFonts');
    if (rFonts === null) {
        return null;
    }
    const attrs = attrsOf(rFonts);
    const ascii = attrs['@_w:ascii'];
    if (typeof ascii === 'string' && ascii.length > 0) {
        return ascii;
    }
    const hAnsi = attrs['@_w:hAnsi'];
    if (typeof hAnsi === 'string' && hAnsi.length > 0) {
        return hAnsi;
    }
    return null;
}
function textOfInlines(inlines: readonly DocxInline[]): string {
    const parts: string[] = [];
    for (const inline of inlines) {
        if (inline.kind === 'text') {
            parts.push(inline.text);
        }
        else if (inline.kind === 'sym') {
            parts.push(String.fromCharCode(inline.charCode));
        }
        else if (inline.kind === 'break') {
            parts.push('\n');
        }
    }
    return parts.join('');
}
function computeAllBold(inlines: readonly DocxInline[]): boolean {
    let sawContent = false;
    for (const inline of inlines) {
        if (inline.kind !== 'text' || inline.text.trim().length === 0) {
            continue;
        }
        if (!inline.bold) {
            return false;
        }
        sawContent = true;
    }
    return sawContent;
}
function readRelationships(zip: ZipArchive): Map<string, DocxRelationship> {
    const relationships = new Map<string, DocxRelationship>();
    if (!zip.has(RELATIONSHIPS_PART)) {
        return relationships;
    }
    const root = rootElementOf(parseXmlPart(zip.read(RELATIONSHIPS_PART), RELATIONSHIPS_PART), 'Relationships');
    if (root === null) {
        return relationships;
    }
    const seenIds = new Set<string>();
    for (const child of childrenOf(root)) {
        if (tagNameOf(child) !== 'Relationship') {
            continue;
        }
        const attrs = attrsOf(child);
        const id = attrs['@_Id'];
        if (typeof id !== 'string' || id.length === 0) {
            continue;
        }
        if (seenIds.has(id)) {
            throw new DocxImportError('not-a-docx', `${RELATIONSHIPS_PART} declares the relationship id ${JSON.stringify(id)} more than once`);
        }
        seenIds.add(id);
        const target = attrs['@_Target'];
        if (typeof target !== 'string' || target.length === 0 || target.length > MAX_RELATIONSHIP_TARGET_CHARS) {
            continue;
        }
        const mode = attrs['@_TargetMode'];
        if (typeof mode === 'string' && mode.trim().toLowerCase() === 'external') {
            relationships.set(id, { partName: target, external: true });
            continue;
        }
        const partName = firstExistingPart(zip, [
            resolveInternalTarget(target, true),
            resolveInternalTarget(target, false),
        ]);
        if (partName === null) {
            continue;
        }
        relationships.set(id, { partName, external: false });
    }
    return relationships;
}
function firstExistingPart(zip: ZipArchive, candidates: readonly (string | null)[]): string | null {
    for (const candidate of candidates) {
        if (candidate !== null && zip.has(candidate)) {
            return candidate;
        }
    }
    return null;
}
function resolveInternalTarget(target: string, percentDecode: boolean): string | null {
    let path = target;
    const fragment = path.indexOf('#');
    if (fragment >= 0) {
        path = path.slice(0, fragment);
    }
    const query = path.indexOf('?');
    if (query >= 0) {
        path = path.slice(0, query);
    }
    if (path.length === 0) {
        return null;
    }
    let decoded: string;
    if (percentDecode) {
        try {
            decoded = decodeURIComponent(path);
        }
        catch (err) {
            return null;
        }
    }
    else {
        decoded = path;
    }
    const isAbsolute = decoded.charAt(0) === '/';
    const combined = isAbsolute ? decoded.slice(1) : `${RELATIONSHIP_BASE}/${decoded}`;
    const segments: string[] = [];
    for (const segment of combined.split('/')) {
        if (segment.length === 0 || segment === '.') {
            continue;
        }
        if (segment === '..') {
            if (segments.length === 0) {
                return null;
            }
            segments.pop();
            continue;
        }
        segments.push(segment);
    }
    return segments.length === 0 ? null : segments.join('/');
}
interface ContentTypeMaps {
    byExtension: Map<string, string>;
    byPartName: Map<string, string>;
}
function readContentTypes(zip: ZipArchive): ContentTypeMaps {
    const maps: ContentTypeMaps = { byExtension: new Map(), byPartName: new Map() };
    if (!zip.has(CONTENT_TYPES_PART)) {
        return maps;
    }
    const root = rootElementOf(parseXmlPart(zip.read(CONTENT_TYPES_PART), CONTENT_TYPES_PART), 'Types');
    if (root === null) {
        return maps;
    }
    for (const child of childrenOf(root)) {
        const tag = tagNameOf(child);
        const attrs = attrsOf(child);
        const contentType = attrs['@_ContentType'];
        if (typeof contentType !== 'string' || contentType.length === 0) {
            continue;
        }
        if (tag === 'Default') {
            const extension = attrs['@_Extension'];
            if (typeof extension === 'string' && extension.length > 0) {
                maps.byExtension.set(extension.toLowerCase(), contentType);
            }
            continue;
        }
        if (tag === 'Override') {
            const partName = attrs['@_PartName'];
            if (typeof partName === 'string' && partName.length > 0) {
                maps.byPartName.set(stripLeadingSlash(partName), contentType);
            }
        }
    }
    return maps;
}
function lookupContentType(maps: ContentTypeMaps, partName: string): string {
    const normalized = stripLeadingSlash(partName);
    const override = maps.byPartName.get(normalized);
    if (override !== undefined) {
        return usableContentType(override);
    }
    const extension = extensionOf(normalized);
    if (extension !== null) {
        const byExtension = maps.byExtension.get(extension);
        if (byExtension !== undefined) {
            return usableContentType(byExtension);
        }
    }
    return DEFAULT_CONTENT_TYPE;
}
function usableContentType(contentType: string): string {
    return contentType.length > MAX_CONTENT_TYPE_CHARS ? DEFAULT_CONTENT_TYPE : contentType;
}
function stripLeadingSlash(partName: string): string {
    return partName.charAt(0) === '/' ? partName.slice(1) : partName;
}
function extensionOf(partName: string): string | null {
    const dot = partName.lastIndexOf('.');
    const slash = partName.lastIndexOf('/');
    if (dot <= slash || dot < 0 || dot === partName.length - 1) {
        return null;
    }
    return partName.slice(dot + 1).toLowerCase();
}
function rootElementOf(parsed: unknown, expectedTag: string): XmlNode | null {
    for (const node of nodesOf(parsed)) {
        const tag = tagNameOf(node);
        if (tag === null || tag === '#text' || tag.charAt(0) === '?' || tag.charAt(0) === '!') {
            continue;
        }
        return tag === expectedTag ? node : null;
    }
    return null;
}
function findDescendantAttribute(root: XmlNode, tag: string, attribute: string, baseDepth: number): string | null {
    const stack: {
        node: XmlNode;
        depth: number;
    }[] = [{ node: root, depth: baseDepth }];
    while (stack.length > 0) {
        const current = stack.pop()!;
        guardDepth(current.depth);
        if (tagNameOf(current.node) === tag) {
            const value = attrsOf(current.node)[attribute];
            if (typeof value === 'string' && value.length > 0) {
                return value;
            }
        }
        const children = childrenOf(current.node);
        for (let i = children.length - 1; i >= 0; i--) {
            stack.push({ node: children[i], depth: current.depth + 1 });
        }
    }
    return null;
}
function guardDepth(depth: number): void {
    if (depth > MAX_ELEMENT_DEPTH) {
        throw new DocxImportError('document-too-complex', `The document nests elements more than ${MAX_ELEMENT_DEPTH} levels deep`);
    }
}
