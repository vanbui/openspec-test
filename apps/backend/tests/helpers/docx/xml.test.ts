import { XMLValidator } from 'fast-xml-parser';
import { describe, it } from "node:test";
import { expect } from "./expect";
import { DocxImportError, MAX_XML_PART_BYTES } from '../../../src/lms/docx/types';
import { attrsOf, childrenOf, findChild, MAX_XML_ATTRIBUTES, MAX_XML_ELEMENT_DEPTH, MAX_XML_ELEMENTS, nodesOf, parseXmlPart, tagNameOf, textOf, } from '../../../src/lms/docx/xml';
function utf8(text: string): Buffer {
    return Buffer.from(text, 'utf8');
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
function rootOf(parsed: unknown): Record<string, unknown> {
    const root = nodesOf(parsed).find((node) => {
        const tag = tagNameOf(node);
        return tag !== null && tag.charAt(0) !== '?';
    });
    expect(root).toBeDefined();
    return root as Record<string, unknown>;
}
describe('parseXmlPart', () => {
    it('parses a well-formed part into ordered nodes', () => {
        const parsed = parseXmlPart(utf8('<?xml version="1.0" encoding="UTF-8"?><w:p><w:r><w:t>hello</w:t></w:r></w:p>'), 'word/document.xml');
        const root = rootOf(parsed);
        expect(tagNameOf(root)).toBe('w:p');
        expect(textOf(root)).toBe('hello');
    });
    it('preserves sibling order', () => {
        const parsed = parseXmlPart(utf8('<r><a/><b/><a/></r>'), 'part.xml');
        const children = childrenOf(rootOf(parsed));
        expect(children.map(tagNameOf)).toEqual(['a', 'b', 'a']);
    });
    it('rejects a part larger than MAX_XML_PART_BYTES with document-too-complex', () => {
        const oversized = Buffer.alloc(MAX_XML_PART_BYTES + 1, 0x20);
        const error = catchImportError(() => parseXmlPart(oversized, 'word/document.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('accepts a part exactly at MAX_XML_PART_BYTES', { timeout: 30000 }, () => {
        const prefix = '<r>';
        const suffix = '</r>';
        const padding = ' '.repeat(MAX_XML_PART_BYTES - prefix.length - suffix.length);
        const buffer = utf8(prefix + padding + suffix);
        expect(buffer.length).toBe(MAX_XML_PART_BYTES);
        expect(() => parseXmlPart(buffer, 'part.xml')).not.toThrow();
    });
    it('rejects a DOCTYPE declaration at the very start of the part', () => {
        const error = catchImportError(() => parseXmlPart(utf8('<!DOCTYPE r><r/>'), 'part.xml'));
        expect(error.code).toBe('xml-doctype-rejected');
    });
    it('rejects a DOCTYPE pushed far beyond the first 2 KB by whitespace and comments', () => {
        const padding = `<!--${'p'.repeat(4096)}-->${' '.repeat(4096)}`;
        expect(padding.length).toBeGreaterThan(2048);
        const error = catchImportError(() => parseXmlPart(utf8(`${padding}<!DOCTYPE r><r/>`), 'part.xml'));
        expect(error.code).toBe('xml-doctype-rejected');
    });
    it('rejects a lower-case doctype declaration (the scan is case-insensitive)', () => {
        const error = catchImportError(() => parseXmlPart(utf8('<!doctype r><r/>'), 'part.xml'));
        expect(error.code).toBe('xml-doctype-rejected');
    });
    it('rejects an ENTITY declaration appearing anywhere in the part', () => {
        const payload = `<r>${' '.repeat(4096)}<!ENTITY lol "lol"></r>`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'part.xml'));
        expect(error.code).toBe('xml-doctype-rejected');
    });
    it('rejects a billion-laughs payload before any expansion can happen', () => {
        const payload = '<?xml version="1.0"?>\n' +
            '<!DOCTYPE lolz [\n' +
            ' <!ENTITY lol "lol">\n' +
            ' <!ENTITY lol1 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">\n' +
            ' <!ENTITY lol2 "&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;">\n' +
            ' <!ENTITY lol3 "&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;">\n' +
            ']>\n' +
            '<lolz>&lol3;</lolz>';
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'part.xml'));
        expect(error.code).toBe('xml-doctype-rejected');
    });
    it('rejects mismatched tags that the parser itself accepts silently', () => {
        const error = catchImportError(() => parseXmlPart(utf8('<a><b></a>'), 'part.xml'));
        expect(error.code).toBe('xml-malformed');
    });
    it('rejects an unclosed tag', () => {
        const error = catchImportError(() => parseXmlPart(utf8('<a><b></b>'), 'part.xml'));
        expect(error.code).toBe('xml-malformed');
    });
    it('rejects a part that is not XML at all', () => {
        const error = catchImportError(() => parseXmlPart(Buffer.from([0x50, 0x4b, 0x03, 0x04]), 'part.xml'));
        expect(error.code).toBe('xml-malformed');
    });
    it('names the offending part in the error message', () => {
        const error = catchImportError(() => parseXmlPart(utf8('<a><b></a>'), 'word/document.xml'));
        expect(error.message).toContain('word/document.xml');
    });
    it('handles a UTF-8 byte order mark', () => {
        const parsed = parseXmlPart(utf8('﻿<r>bom</r>'), 'part.xml');
        const root = rootOf(parsed);
        expect(tagNameOf(root)).toBe('r');
        expect(textOf(root)).toBe('bom');
    });
    it('still rejects a DOCTYPE that follows a byte order mark', () => {
        const error = catchImportError(() => parseXmlPart(utf8('﻿<!DOCTYPE r><r/>'), 'part.xml'));
        expect(error.code).toBe('xml-doctype-rejected');
    });
    it('decodes predefined entities and numeric character references', () => {
        const parsed = parseXmlPart(utf8('<r>a&amp;b&lt;c&#65;d&#x42;e</r>'), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('a&b<cAdBe');
    });
    it('does not double-decode an escaped ampersand', () => {
        const parsed = parseXmlPart(utf8('<r>&amp;#65;</r>'), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('&#65;');
    });
    it('exposes attributes under the @_ prefix', () => {
        const parsed = parseXmlPart(utf8('<w:t xml:space="preserve" w:val="1">x</w:t>'), 'part.xml');
        expect(attrsOf(rootOf(parsed))).toEqual({ '@_xml:space': 'preserve', '@_w:val': '1' });
    });
    it('keeps attribute values as raw strings', () => {
        const parsed = parseXmlPart(utf8('<a n="007" b="true"/>'), 'part.xml');
        const attrs = attrsOf(rootOf(parsed));
        expect(attrs['@_n']).toBe('007');
        expect(attrs['@_b']).toBe('true');
    });
    it('does not trim text values', () => {
        const parsed = parseXmlPart(utf8('<w:t xml:space="preserve">  padded  </w:t>'), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('  padded  ');
    });
    it('produces output that is itself well-formed per XMLValidator (sanity check of the fixture)', () => {
        expect(XMLValidator.validate('<a><b/></a>')).toBe(true);
    });
});
describe('parseXmlPart — complexity caps', () => {
    function nested(depth: number): string {
        return `${'<a>'.repeat(depth)}${'</a>'.repeat(depth)}`;
    }
    it('rejects a part with more elements than MAX_XML_ELEMENTS', () => {
        const payload = `<r>${'<a/>'.repeat(MAX_XML_ELEMENTS)}</r>`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'word/document.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('accepts a part with exactly MAX_XML_ELEMENTS elements', () => {
        const payload = `<r>${'<a/>'.repeat(MAX_XML_ELEMENTS - 1)}</r>`;
        expect(() => parseXmlPart(utf8(payload), 'part.xml')).not.toThrow();
    });
    it('rejects a part nested deeper than MAX_XML_ELEMENT_DEPTH', () => {
        const error = catchImportError(() => parseXmlPart(utf8(nested(MAX_XML_ELEMENT_DEPTH + 1)), 'part.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('accepts a part nested exactly MAX_XML_ELEMENT_DEPTH deep', () => {
        expect(() => parseXmlPart(utf8(nested(MAX_XML_ELEMENT_DEPTH)), 'part.xml')).not.toThrow();
    });
    it('rejects a part with more attributes than MAX_XML_ATTRIBUTES', () => {
        const element = `<e${' a="1"'.repeat(100)}/>`;
        const payload = `<r>${element.repeat(MAX_XML_ATTRIBUTES / 100 + 1)}</r>`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'word/document.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('does not let a processing instruction hide a subtree from the pre-scan', () => {
        const payload = `<?pi > <!-- ?><r>${'<a>'.repeat(500)}${'</a>'.repeat(500)}</r><!-- -->`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'part.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('rejects an oversized processing instruction', () => {
        const payload = `<?target ${'a="1" '.repeat(2000)}?><r>ok</r>`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'part.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('still accepts an ordinary XML declaration', () => {
        const parsed = parseXmlPart(utf8('<?xml version="1.0" encoding="UTF-8"?><r>ok</r>'), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('ok');
    });
    it('does not count an = inside text or inside an attribute value as an attribute', () => {
        const payload = `<r a="x=y=z">${'a = b '.repeat(50000)}</r>`;
        expect(() => parseXmlPart(utf8(payload), 'part.xml')).not.toThrow();
    });
    it('rejects an oversized part fast, without letting the validator or parser walk it', () => {
        const started = Date.now();
        const error = catchImportError(() => parseXmlPart(utf8('<a>'.repeat(500000)), 'part.xml'));
        expect(error.code).toBe('document-too-complex');
        expect(Date.now() - started).toBeLessThan(2000);
    });
    it('counts elements per call, so a second part starts from zero', () => {
        const payload = `<r>${'<a/>'.repeat(MAX_XML_ELEMENTS - 1)}</r>`;
        expect(() => parseXmlPart(utf8(payload), 'part.xml')).not.toThrow();
        expect(() => parseXmlPart(utf8(payload), 'part.xml')).not.toThrow();
    });
    it('rejects a CDATA section rather than letting it bypass the element cap', () => {
        const payload = `<r>${'<![CDATA[x]]>'.repeat(MAX_XML_ELEMENTS)}</r>`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'word/document.xml'));
        expect(error.code).toBe('xml-malformed');
        expect(error.message).toContain('CDATA');
    });
    it('rejects even a single CDATA section', () => {
        const error = catchImportError(() => parseXmlPart(utf8('<r><![CDATA[hello]]></r>'), 'part.xml'));
        expect(error.code).toBe('xml-malformed');
    });
    it('rejects pseudo-CDATA spellings, not just the canonical one', () => {
        for (const payload of ['<r><![cdata[x]]></r>', '<r><![IGNORE[x]]></r>', '<r><![x]]></r>']) {
            const error = catchImportError(() => parseXmlPart(utf8(payload), 'part.xml'));
            expect(error.code).toBe('xml-malformed');
        }
    });
    it('rejects an oversized number of ampersand entity references', () => {
        const payload = `<r>${'&amp;'.repeat(200001)}</r>`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'word/document.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('rejects a part with more entity references than the expansion budget', () => {
        const payload = `<r>${'&#65;'.repeat(200001)}</r>`;
        const error = catchImportError(() => parseXmlPart(utf8(payload), 'word/document.xml'));
        expect(error.code).toBe('document-too-complex');
    });
    it('accepts a document-plausible number of entity references', () => {
        const parsed = parseXmlPart(utf8(`<r>${'&#65;'.repeat(5000)}</r>`), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('A'.repeat(5000));
    });
});
describe('parseXmlPart — decoding', () => {
    it('rejects invalid UTF-8 rather than substituting replacement characters', () => {
        const buffer = Buffer.concat([Buffer.from('<r>', 'utf8'), Buffer.from([0xc3, 0x28]), Buffer.from('</r>', 'utf8')]);
        const error = catchImportError(() => parseXmlPart(buffer, 'part.xml'));
        expect(error.code).toBe('xml-malformed');
    });
    it('rejects a UTF-16 byte order mark explicitly, even when the payload hides a DOCTYPE', () => {
        const buffer = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<!DOCTYPE r><r/>', 'utf16le')]);
        const error = catchImportError(() => parseXmlPart(buffer, 'part.xml'));
        expect(error.code).toBe('xml-malformed');
        expect(error.message).toContain('UTF-16 byte order mark');
    });
    it('rejects a declared encoding that is not UTF-8', () => {
        const error = catchImportError(() => parseXmlPart(utf8('<?xml version="1.0" encoding="ISO-8859-1"?><r/>'), 'part.xml'));
        expect(error.code).toBe('xml-malformed');
    });
    it('accepts the UTF-8 encoding declaration Word writes', () => {
        const parsed = parseXmlPart(utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><r>ok</r>'), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('ok');
    });
    it('rejects a literal NUL, which XMLValidator accepts', () => {
        const payload = Buffer.concat([Buffer.from('<r>a', 'utf8'), Buffer.from([0x00]), Buffer.from('b</r>', 'utf8')]);
        expect(XMLValidator.validate(payload.toString('utf8'))).toBe(true);
        const error = catchImportError(() => parseXmlPart(payload, 'part.xml'));
        expect(error.code).toBe('xml-malformed');
    });
    it('rejects a disallowed C0 control written as a numeric character reference', () => {
        expect(catchImportError(() => parseXmlPart(utf8('<r>a&#0;b</r>'), 'part.xml')).code).toBe('xml-malformed');
        expect(catchImportError(() => parseXmlPart(utf8('<r>a&#x1F;b</r>'), 'part.xml')).code).toBe('xml-malformed');
    });
    it('still accepts the three control characters XML does allow, escaped or literal', () => {
        const parsed = parseXmlPart(utf8('<r>a&#9;b&#10;c&#x0D;d</r>'), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('a\tb\nc\rd');
    });
    it('parses non-ASCII text unchanged', () => {
        const parsed = parseXmlPart(utf8('<r>an em dash — a ballot box ☑ an emoji 😀</r>'), 'part.xml');
        expect(textOf(rootOf(parsed))).toBe('an em dash — a ballot box ☑ an emoji 😀');
    });
});
describe('node helpers', () => {
    const parsed = parseXmlPart(Buffer.from('<w:p><w:pPr><w:numPr/></w:pPr><w:r><w:t>a</w:t></w:r><w:r><w:t>b</w:t></w:r></w:p>', 'utf8'), 'part.xml');
    const paragraph = rootOf(parsed);
    it('nodesOf returns [] for a non-array input', () => {
        expect(nodesOf(null)).toEqual([]);
        expect(nodesOf(42)).toEqual([]);
        expect(nodesOf({ a: [] })).toEqual([]);
    });
    it('tagNameOf ignores the attribute bag key', () => {
        const withAttrs = rootOf(parseXmlPart(Buffer.from('<w:t w:val="1"/>', 'utf8'), 'part.xml'));
        expect(tagNameOf(withAttrs)).toBe('w:t');
    });
    it('tagNameOf returns null for a non-node', () => {
        expect(tagNameOf(null)).toBeNull();
        expect(tagNameOf('text')).toBeNull();
    });
    it('childrenOf returns the ordered child nodes', () => {
        expect(childrenOf(paragraph).map(tagNameOf)).toEqual(['w:pPr', 'w:r', 'w:r']);
    });
    it('childrenOf returns [] for a text node and for a non-node', () => {
        const textNode = childrenOf(childrenOf(childrenOf(paragraph)[1])[0])[0];
        expect(tagNameOf(textNode)).toBe('#text');
        expect(childrenOf(textNode)).toEqual([]);
        expect(childrenOf(undefined)).toEqual([]);
    });
    it('attrsOf returns an empty object when there are no attributes', () => {
        expect(attrsOf(paragraph)).toEqual({});
    });
    it('findChild returns the first matching direct child, or null', () => {
        const pPr = findChild(paragraph, 'w:pPr');
        expect(pPr).not.toBeNull();
        expect(findChild(pPr, 'w:numPr')).not.toBeNull();
        expect(findChild(paragraph, 'w:numPr')).toBeNull();
        expect(findChild(null, 'w:r')).toBeNull();
    });
    it('textOf concatenates every text descendant in order', () => {
        expect(textOf(paragraph)).toBe('ab');
    });
});
