import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import { DocxImportError, MAX_XML_PART_BYTES } from './types';
export type XmlNode = Record<string, unknown>;
export const ATTRIBUTE_BAG_KEY = ':@';
export const ATTRIBUTE_PREFIX = '@_';
export const TEXT_NODE_KEY = '#text';
const MAX_XML_ENTITY_EXPANSIONS = 200000;
const XML_OPTIONS = {
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: ATTRIBUTE_PREFIX,
    trimValues: false,
    parseTagValue: false,
    parseAttributeValue: false,
    processEntities: true,
    htmlEntities: true,
    ignorePiTags: true,
};
const PARSER_ENTITY_OPTIONS = {
    processEntities: { enabled: true, maxTotalExpansions: MAX_XML_ENTITY_EXPANSIONS },
};
export const MAX_XML_ELEMENTS = 200000;
export const MAX_XML_ELEMENT_DEPTH = 256;
export const MAX_XML_ATTRIBUTES = 400000;
export const MAX_XML_PROCESSING_INSTRUCTION_CHARS = 4096;
// The validator's time grows with the square of a run of white space at the end of a tag: 80 KB takes 4 seconds.
export const MAX_XML_TAG_WHITE_SPACE_RUN = 256;
function createParser(partName: string): XMLParser {
    let elements = 0;
    return new XMLParser({
        ...XML_OPTIONS,
        ...PARSER_ENTITY_OPTIONS,
        maxNestedTags: MAX_XML_ELEMENT_DEPTH + 1,
        updateTag(_tagName: string, jPath: string): boolean {
            elements++;
            if (elements > MAX_XML_ELEMENTS) {
                throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} contains more than ${MAX_XML_ELEMENTS} elements`);
            }
            if (depthOf(jPath) > MAX_XML_ELEMENT_DEPTH) {
                throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} nests elements more than ${MAX_XML_ELEMENT_DEPTH} levels deep`);
            }
            return true;
        },
    });
}
function depthOf(jPath: string): number {
    let depth = 1;
    for (let i = 0; i < jPath.length; i++) {
        if (jPath.charAt(i) === '.') {
            depth++;
        }
    }
    return depth;
}
const builder = new XMLBuilder({ ...XML_OPTIONS, suppressBooleanAttributes: false });
const DOCTYPE_OR_ENTITY_PATTERN = /<!(?:DOCTYPE|ENTITY)/i;
const CDATA_PATTERN = /<!\[/;
const ENCODING_DECLARATION_PATTERN = /^<\?xml\s[^>]*?encoding\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
const ILLEGAL_XML_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]|&#(?:0*(?:[0-8]|1[124-9]|2[0-9]|3[01])|[xX]0*(?:[0-8]|[bBcCeEfF]|1[0-9a-fA-F]));/;
export function parseXmlPart(buffer: Buffer, partName: string): unknown {
    if (buffer.length > MAX_XML_PART_BYTES) {
        throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} is ${buffer.length} bytes, exceeding the maximum of ${MAX_XML_PART_BYTES}`);
    }
    const text = decodeUtf8(buffer, partName);
    if (ILLEGAL_XML_CHARACTER_PATTERN.test(text)) {
        throw malformed(partName, 'it contains a character that is not legal in XML 1.0');
    }
    if (DOCTYPE_OR_ENTITY_PATTERN.test(text)) {
        throw new DocxImportError('xml-doctype-rejected', `XML part ${JSON.stringify(partName)} contains a document type or entity declaration, which is not accepted`);
    }
    if (CDATA_PATTERN.test(text)) {
        throw malformed(partName, 'it contains a CDATA section, which this importer does not accept');
    }
    scanXmlStructure(text, partName);
    const entityReferences = countEntityReferences(text);
    if (entityReferences > MAX_XML_ENTITY_EXPANSIONS) {
        throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} contains more than ${MAX_XML_ENTITY_EXPANSIONS} entity references`);
    }
    let validation: unknown;
    try {
        validation = XMLValidator.validate(text);
    }
    catch (err) {
        throw malformed(partName, err);
    }
    if (validation !== true) {
        throw malformed(partName, validation);
    }
    try {
        return createParser(partName).parse(text);
    }
    catch (err) {
        if (err instanceof DocxImportError) {
            throw err;
        }
        if (isResourceLimitError(err)) {
            throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} exceeds a parser resource limit: ${describe(err)}`);
        }
        throw malformed(partName, err);
    }
}
function decodeUtf8(buffer: Buffer, partName: string): string {
    if (buffer.length >= 2 &&
        ((buffer[0] === 0xff && buffer[1] === 0xfe) || (buffer[0] === 0xfe && buffer[1] === 0xff))) {
        throw malformed(partName, 'it starts with a UTF-16 byte order mark; only UTF-8 parts are accepted');
    }
    let text: string;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    }
    catch (err) {
        throw malformed(partName, 'it is not valid UTF-8');
    }
    const declared = ENCODING_DECLARATION_PATTERN.exec(text);
    if (declared !== null) {
        const encoding = (declared[1] !== undefined ? declared[1] : declared[2]).trim().toLowerCase();
        if (encoding !== 'utf-8' && encoding !== 'utf8') {
            throw malformed(partName, `it declares the encoding ${JSON.stringify(encoding)}; only UTF-8 parts are accepted`);
        }
    }
    return text;
}
function scanXmlStructure(text: string, partName: string): void {
    const length = text.length;
    let elements = 0;
    let attributes = 0;
    let depth = 0;
    let index = 0;
    while (index < length) {
        const open = text.indexOf('<', index);
        if (open === -1) {
            return;
        }
        index = open + 1;
        if (text.startsWith('!--', index)) {
            const end = text.indexOf('-->', index);
            if (end === -1) {
                return;
            }
            index = end + 3;
            continue;
        }
        if (text.charAt(index) === '?') {
            const end = text.indexOf('?>', index);
            if (end === -1) {
                return;
            }
            if (end - index > MAX_XML_PROCESSING_INSTRUCTION_CHARS) {
                throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} contains a processing instruction longer than ${MAX_XML_PROCESSING_INSTRUCTION_CHARS} characters`);
            }
            index = end + 2;
            continue;
        }
        if (text.charAt(index) === '!') {
            const end = text.indexOf('>', index);
            if (end === -1) {
                return;
            }
            index = end + 1;
            continue;
        }
        const closing = text.charAt(index) === '/';
        if (closing) {
            index += 1;
        }
        let quote = '';
        let whiteSpace = 0;
        let selfClosing = false;
        let terminated = false;
        while (index < length) {
            const character = text.charAt(index);
            index += 1;
            if (quote !== '') {
                if (character === quote) {
                    quote = '';
                }
                continue;
            }
            if (/\s/.test(character)) {
                whiteSpace += 1;
                if (whiteSpace > MAX_XML_TAG_WHITE_SPACE_RUN) {
                    throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} contains a tag with more than ${MAX_XML_TAG_WHITE_SPACE_RUN} white-space characters in a row`);
                }
                continue;
            }
            whiteSpace = 0;
            if (character === '"' || character === "'") {
                quote = character;
                continue;
            }
            if (character === '=') {
                attributes += 1;
                if (attributes > MAX_XML_ATTRIBUTES) {
                    throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} contains more than ${MAX_XML_ATTRIBUTES} attributes`);
                }
                continue;
            }
            if (character === '>') {
                selfClosing = index >= 2 && text.charAt(index - 2) === '/';
                terminated = true;
                break;
            }
        }
        if (!terminated) {
            return;
        }
        if (closing) {
            depth -= 1;
            continue;
        }
        elements += 1;
        if (elements > MAX_XML_ELEMENTS) {
            throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} contains more than ${MAX_XML_ELEMENTS} elements`);
        }
        if (!selfClosing) {
            depth += 1;
            if (depth > MAX_XML_ELEMENT_DEPTH) {
                throw new DocxImportError('document-too-complex', `XML part ${JSON.stringify(partName)} nests elements more than ${MAX_XML_ELEMENT_DEPTH} levels deep`);
            }
        }
    }
}
function countEntityReferences(text: string): number {
    let count = 0;
    let index = text.indexOf('&');
    while (index !== -1) {
        count += 1;
        if (count > MAX_XML_ENTITY_EXPANSIONS) {
            return count;
        }
        index = text.indexOf('&', index + 1);
    }
    return count;
}
function isResourceLimitError(err: unknown): boolean {
    const message = err instanceof Error ? err.message : '';
    return /expansion limit exceeded|expanded content size exceeded|maximum nested tags exceeded/i.test(message);
}
function malformed(partName: string, detail: unknown): DocxImportError {
    return new DocxImportError('xml-malformed', `XML part ${JSON.stringify(partName)} is not well-formed XML: ${describe(detail)}`);
}
function describe(detail: unknown): string {
    if (detail instanceof Error) {
        return detail.message;
    }
    if (detail !== null && typeof detail === 'object') {
        const err = (detail as {
            err?: {
                msg?: unknown;
                line?: unknown;
            };
        }).err;
        if (err && typeof err === 'object') {
            return `${String(err.msg)} (line ${String(err.line)})`;
        }
    }
    return String(detail);
}
export function serializeXmlNodes(nodes: readonly XmlNode[]): string {
    return String(builder.build(nodes.slice()));
}
export function nodesOf(value: unknown): XmlNode[] {
    return Array.isArray(value) ? (value as XmlNode[]) : [];
}
export function tagNameOf(node: unknown): string | null {
    if (node === null || typeof node !== 'object' || Array.isArray(node)) {
        return null;
    }
    const keys = Object.keys(node as object);
    for (const key of keys) {
        if (key !== ATTRIBUTE_BAG_KEY) {
            return key;
        }
    }
    return null;
}
export function childrenOf(node: unknown): XmlNode[] {
    const tag = tagNameOf(node);
    if (tag === null) {
        return [];
    }
    return nodesOf((node as XmlNode)[tag]);
}
export function attrsOf(node: unknown): Record<string, string> {
    if (node === null || typeof node !== 'object' || Array.isArray(node)) {
        return {};
    }
    const bag = (node as XmlNode)[ATTRIBUTE_BAG_KEY];
    if (bag === null || typeof bag !== 'object' || Array.isArray(bag)) {
        return {};
    }
    return bag as Record<string, string>;
}
export function findChild(node: unknown, tag: string): XmlNode | null {
    const children = childrenOf(node);
    for (const child of children) {
        if (tagNameOf(child) === tag) {
            return child;
        }
    }
    return null;
}
export function textOf(node: unknown): string {
    const parts: string[] = [];
    const stack: unknown[] = [node];
    while (stack.length > 0) {
        const current = stack.pop();
        const tag = tagNameOf(current);
        if (tag === null) {
            continue;
        }
        if (tag === TEXT_NODE_KEY) {
            const value = (current as XmlNode)[TEXT_NODE_KEY];
            parts.push(typeof value === 'string' ? value : String(value === null || value === undefined ? '' : value));
            continue;
        }
        const children = childrenOf(current);
        for (let i = children.length - 1; i >= 0; i--) {
            stack.push(children[i]);
        }
    }
    return parts.join('');
}
