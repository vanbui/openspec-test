import { describe, it } from "node:test";
import { expect } from "./expect";
import { resolveAnswerMarking, scanOptionPrefix, stripOptionPrefix } from '../../../src/lms/docx/answer-marking';
import type { DocxInline, DocxParagraph } from '../../../src/lms/docx/extract';
function textInline(text: string, bold = false, font: string | null = null): DocxInline {
    return { kind: 'text', text, bold, font };
}
function symInline(font: string, charCode: number): DocxInline {
    return { kind: 'sym', font, charCode };
}
function ommlInline(): DocxInline {
    return { kind: 'omml', xml: '<m:oMath/>', display: false };
}
function imageInline(): DocxInline {
    return { kind: 'image', relationshipId: 'rId7' };
}
function breakInline(): DocxInline {
    return { kind: 'break' };
}
function derivedText(inlines: readonly DocxInline[]): string {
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
function derivedAllBold(inlines: readonly DocxInline[]): boolean {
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
let nextParagraphIndex = 1;
function makeParagraph(inlines: readonly DocxInline[], overrides: Partial<DocxParagraph> = {}): DocxParagraph {
    const paragraph: DocxParagraph = {
        index: nextParagraphIndex++,
        inlines: inlines.slice(),
        text: derivedText(inlines),
        allBold: derivedAllBold(inlines),
        isListItem: false,
    };
    return { ...paragraph, ...overrides };
}
function line(text: string, overrides: Partial<DocxParagraph> = {}): DocxParagraph {
    return makeParagraph([textInline(text)], overrides);
}
function boldLine(text: string): DocxParagraph {
    return makeParagraph([textInline(text, true)]);
}
function codesOf(warnings: readonly {
    code: string;
}[]): string[] {
    return warnings.map((warning) => warning.code);
}
const UNICODE_CHECKED: {
    name: string;
    glyph: string;
}[] = [
    { name: 'U+2611 BALLOT BOX WITH CHECK', glyph: '☑' },
    { name: 'U+2612 BALLOT BOX WITH X', glyph: '☒' },
    { name: 'U+1F5F9 BALLOT BOX WITH BOLD CHECK', glyph: '\u{1F5F9}' },
    { name: 'U+2713 CHECK MARK', glyph: '✓' },
    { name: 'U+2714 HEAVY CHECK MARK', glyph: '✔' },
    { name: 'U+2705 WHITE HEAVY CHECK MARK', glyph: '✅' },
];
const UNICODE_UNCHECKED: {
    name: string;
    glyph: string;
}[] = [
    { name: 'U+2610 BALLOT BOX', glyph: '☐' },
    { name: 'U+25A1 WHITE SQUARE', glyph: '□' },
    { name: 'U+274F LOWER RIGHT DROP-SHADOWED WHITE SQUARE', glyph: '❏' },
    { name: 'U+25CB WHITE CIRCLE', glyph: '○' },
    { name: 'U+25EF LARGE CIRCLE', glyph: '◯' },
    { name: 'U+2717 BALLOT X', glyph: '✗' },
    { name: 'U+2718 HEAVY BALLOT X', glyph: '✘' },
    { name: 'U+2715 MULTIPLICATION X', glyph: '✕' },
    { name: 'U+2716 HEAVY MULTIPLICATION X', glyph: '✖' },
    { name: 'U+274C CROSS MARK', glyph: '❌' },
];
describe('scanOptionPrefix — Unicode checkbox glyphs', () => {
    for (const entry of UNICODE_CHECKED) {
        it(`treats ${entry.name} as checked`, () => {
            const scan = scanOptionPrefix(line(`${entry.glyph} Alpha`));
            expect(scan.markers['unicode-checkbox']).toEqual({ checked: true, consumed: entry.glyph });
            expect(scan.isOptionLine).toBe(true);
        });
    }
    for (const entry of UNICODE_UNCHECKED) {
        it(`treats ${entry.name} as unchecked`, () => {
            const scan = scanOptionPrefix(line(`${entry.glyph} Alpha`));
            expect(scan.markers['unicode-checkbox']).toEqual({ checked: false, consumed: entry.glyph });
            expect(scan.isOptionLine).toBe(true);
        });
    }
    it('handles the astral glyphs as single characters', () => {
        expect(stripOptionPrefix(line('\u{1F5F9} Alpha'), '\u{1F5F9} Alpha')).toBe('Alpha');
        expect(stripOptionPrefix(line('❌ Beta'), '❌ Beta')).toBe('Beta');
        expect(scanOptionPrefix(line('\u{1F5F9} Alpha')).markers['unicode-checkbox']!.checked).toBe(true);
        expect(scanOptionPrefix(line('❌ Beta')).markers['unicode-checkbox']!.checked).toBe(false);
    });
    it('counts the boxed ballot X as checked but a bare cross as unchecked', () => {
        expect(scanOptionPrefix(line('☒ Alpha')).markers['unicode-checkbox']!.checked).toBe(true);
        expect(scanOptionPrefix(line('✗ Alpha')).markers['unicode-checkbox']!.checked).toBe(false);
        expect(scanOptionPrefix(line('✘ Alpha')).markers['unicode-checkbox']!.checked).toBe(false);
    });
    it('does not treat a checkbox glyph in the middle of a sentence as a marker', () => {
        const scan = scanOptionPrefix(line('Water ☑ is wet'));
        expect(scan.markers['unicode-checkbox']).toBeUndefined();
        expect(scan.isOptionLine).toBe(false);
        expect(stripOptionPrefix(line('Water ☑ is wet'), 'Water ☑ is wet')).toBe('Water ☑ is wet');
    });
});
describe('scanOptionPrefix — Wingdings', () => {
    it('maps the private-use F0FE form and the bare FE form to the same checked verdict', () => {
        const privateUse = makeParagraph([symInline('Wingdings', 0xf0fe), textInline(' Alpha')]);
        const bare = makeParagraph([symInline('Wingdings', 0x00fe), textInline(' Alpha')]);
        expect(scanOptionPrefix(privateUse).markers.wingdings).toEqual({ checked: true, consumedInlineCount: 1 });
        expect(scanOptionPrefix(bare).markers.wingdings).toEqual({ checked: true, consumedInlineCount: 1 });
    });
    it('maps every Wingdings checkbox glyph', () => {
        const table: {
            char: number;
            checked: boolean;
        }[] = [
            { char: 0xf0fe, checked: true },
            { char: 0xf0fd, checked: true },
            { char: 0xf0fc, checked: true },
            { char: 0xf0a8, checked: false },
            { char: 0xf06f, checked: false },
        ];
        for (const entry of table) {
            const scan = scanOptionPrefix(makeParagraph([symInline('Wingdings', entry.char), textInline(' Alpha')]));
            expect(scan.markers.wingdings).toEqual({ checked: entry.checked, consumedInlineCount: 1 });
        }
    });
    it('maps the Wingdings 2 glyphs', () => {
        const table: {
            char: number;
            checked: boolean;
        }[] = [
            { char: 0xf052, checked: true },
            { char: 0xf050, checked: true },
            { char: 0xf0a3, checked: false },
        ];
        for (const entry of table) {
            const scan = scanOptionPrefix(makeParagraph([symInline('Wingdings 2', entry.char), textInline(' Alpha')]));
            expect(scan.markers.wingdings).toEqual({ checked: entry.checked, consumedInlineCount: 1 });
        }
    });
    it('compares the font name case-insensitively with whitespace collapsed', () => {
        const scan = scanOptionPrefix(makeParagraph([symInline('  WINGDINGS   2 ', 0xf052), textInline(' Alpha')]));
        expect(scan.markers.wingdings).toEqual({ checked: true, consumedInlineCount: 1 });
    });
    it('maps a Wingdings-font text inline in the U+F0xx range', () => {
        const paragraph = makeParagraph([textInline('\uF0FE', false, 'Wingdings'), textInline(' Alpha')]);
        expect(scanOptionPrefix(paragraph).markers.wingdings).toEqual({ checked: true, consumedInlineCount: 1 });
        expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Alpha');
    });
    it('ignores a Wingdings-font text inline outside the U+F0xx range', () => {
        const paragraph = makeParagraph([textInline('o Alpha', false, 'Wingdings')]);
        expect(scanOptionPrefix(paragraph).markers.wingdings).toBeUndefined();
        expect(scanOptionPrefix(paragraph).isOptionLine).toBe(false);
    });
    it('does not apply to a Wingdings run that is not a checkbox glyph', () => {
        const paragraph = makeParagraph([symInline('Wingdings', 0xf041), textInline(' Alpha')]);
        const scan = scanOptionPrefix(paragraph);
        expect(scan.markers.wingdings).toBeUndefined();
        expect(scan.isOptionLine).toBe(false);
        const result = resolveAnswerMarking([
            paragraph,
            makeParagraph([symInline('Wingdings', 0xf042), textInline(' Beta')]),
        ]);
        expect(result.candidates).toEqual([]);
        expect(result.answerMarking).toBeNull();
    });
    it('does not treat a mapped code point in a non-Wingdings font as a marker', () => {
        const paragraph = makeParagraph([symInline('Symbol', 0xf0fe), textInline(' Alpha')]);
        expect(scanOptionPrefix(paragraph).markers.wingdings).toBeUndefined();
    });
    it('rejects a charCode whose low byte is mapped but whose encoding is not supported', () => {
        const paragraph = makeParagraph([symInline('Wingdings', 0xf1fe), textInline(' Alpha')]);
        const scan = scanOptionPrefix(paragraph);
        expect(scan.markers.wingdings).toBeUndefined();
        expect(scan.isOptionLine).toBe(false);
    });
    it('does not fall through to the Unicode table for an unmapped glyph in a symbol font', () => {
        const paragraph = makeParagraph([symInline('Wingdings', 0x2611), textInline(' Alpha')]);
        const scan = scanOptionPrefix(paragraph);
        expect(scan.markers.wingdings).toBeUndefined();
        expect(scan.markers['unicode-checkbox']).toBeUndefined();
        expect(scan.isOptionLine).toBe(false);
    });
    it('classifies a w:sym from the character it actually emits, not from an out-of-range charCode', () => {
        const paragraph = makeParagraph([symInline('Cambria Math', 0x1f5f9), textInline(' Alpha')]);
        expect(paragraph.text.charCodeAt(0)).toBe(0xf5f9);
        const scan = scanOptionPrefix(paragraph);
        expect(scan.markers['unicode-checkbox']).toBeUndefined();
        expect(scan.isOptionLine).toBe(false);
    });
});
describe('scanOptionPrefix — ASCII markers', () => {
    const table: {
        marker: string;
        checked: boolean;
    }[] = [
        { marker: '[x]', checked: true },
        { marker: '[X]', checked: true },
        { marker: '[√]', checked: true },
        { marker: '[v]', checked: true },
        { marker: '[V]', checked: true },
        { marker: '[ ]', checked: false },
        { marker: '[]', checked: false },
    ];
    for (const entry of table) {
        it(`treats ${entry.marker} as ${entry.checked ? 'checked' : 'unchecked'}`, () => {
            const paragraph = line(`${entry.marker} Alpha`);
            expect(scanOptionPrefix(paragraph).markers.ascii).toEqual({ checked: entry.checked, consumed: entry.marker });
            expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Alpha');
        });
    }
    it('does not treat a bracketed word as an ASCII marker', () => {
        const scan = scanOptionPrefix(line('[note] Alpha'));
        expect(scan.markers.ascii).toBeUndefined();
        expect(scan.isOptionLine).toBe(false);
    });
});
describe('scanOptionPrefix — enumerators', () => {
    const enumerators = ['A.', 'A)', '(A)', 'a.', 'a)', '1.', '1)', '(1)', '10.', '10)', '(10)'];
    for (const enumerator of enumerators) {
        it(`recognises the enumerator ${enumerator}`, () => {
            const paragraph = line(`${enumerator} Alpha`);
            const scan = scanOptionPrefix(paragraph);
            expect(scan.enumerator).toBe(enumerator);
            expect(scan.isOptionLine).toBe(true);
            expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Alpha');
        });
    }
    it('strips an enumerator that precedes the marker and one that follows it identically', () => {
        const enumeratorFirst = line('A. ☑ Photosynthesis');
        const markerFirst = line('☑ A. Photosynthesis');
        expect(stripOptionPrefix(enumeratorFirst, enumeratorFirst.text)).toBe('Photosynthesis');
        expect(stripOptionPrefix(markerFirst, markerFirst.text)).toBe('Photosynthesis');
        expect(scanOptionPrefix(enumeratorFirst).enumerator).toBe('A.');
        expect(scanOptionPrefix(markerFirst).enumerator).toBe('A.');
        expect(scanOptionPrefix(enumeratorFirst).markers['unicode-checkbox']!.checked).toBe(true);
        expect(scanOptionPrefix(markerFirst).markers['unicode-checkbox']!.checked).toBe(true);
    });
    it('does not mistake a decimal number for a dotted enumerator', () => {
        const paragraph = line('2.5 metres');
        const scan = scanOptionPrefix(paragraph);
        expect(scan.enumerator).toBe('');
        expect(scan.isOptionLine).toBe(false);
        expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('2.5 metres');
    });
    it('treats a Word list-numbered paragraph as an option line with nothing to strip', () => {
        const paragraph = line('Photosynthesis', { isListItem: true });
        const scan = scanOptionPrefix(paragraph);
        expect(scan.isOptionLine).toBe(true);
        expect(scan.enumerator).toBe('');
        expect(scan.markers).toEqual({});
        expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Photosynthesis');
    });
    it('consumes the emoji-presentation variation selector with the marker', () => {
        const paragraph = line('☑️ Alpha');
        const scan = scanOptionPrefix(paragraph);
        expect(scan.markers['unicode-checkbox']).toEqual({ checked: true, consumed: '☑️' });
        expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Alpha');
    });
    it('handles a non-breaking space between the marker and the text', () => {
        const paragraph = line('\u00A0☑\u00A0A.\u00A0Photosynthesis');
        expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Photosynthesis');
        expect(scanOptionPrefix(paragraph).enumerator).toBe('A.');
    });
    it('reads a marker split across inlines and stops at a formula placeholder', () => {
        const paragraph = makeParagraph([textInline('['), textInline('x] '), ommlInline(), textInline(' Alpha')]);
        const scan = scanOptionPrefix(paragraph);
        expect(scan.markers.ascii).toEqual({ checked: true, consumed: '[x]' });
        expect(stripOptionPrefix(paragraph, '[x] ⟦formula:f1⟧ Alpha')).toBe('⟦formula:f1⟧ Alpha');
    });
    it('stops the prefix at an image inline', () => {
        const paragraph = makeParagraph([textInline('☑ '), imageInline(), textInline(' Alpha')]);
        expect(scanOptionPrefix(paragraph).markers['unicode-checkbox']!.checked).toBe(true);
        expect(stripOptionPrefix(paragraph, '☑ ⟦image:i1⟧ Alpha')).toBe('⟦image:i1⟧ Alpha');
    });
    it('treats a leading line break as whitespace', () => {
        const paragraph = makeParagraph([breakInline(), textInline('☑ Alpha')]);
        expect(scanOptionPrefix(paragraph).markers['unicode-checkbox']!.checked).toBe(true);
        expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Alpha');
    });
    it('leaves a line with no prefix untouched', () => {
        const paragraph = line('Just a sentence.');
        const scan = scanOptionPrefix(paragraph);
        expect(scan.enumerator).toBe('');
        expect(scan.markers).toEqual({});
        expect(scan.isOptionLine).toBe(false);
        expect(stripOptionPrefix(paragraph, paragraph.text)).toBe('Just a sentence.');
    });
});
describe('resolveAnswerMarking — a single layer', () => {
    it('uses the Unicode checkbox layer', () => {
        const result = resolveAnswerMarking([line('☐ Alpha'), line('☑ Beta'), line('☐ Gamma')]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([1]);
        expect(result.candidates).toEqual([
            { kind: 'unicode-checkbox', completeness: 'complete', correctOptionIndexes: [1] },
        ]);
        expect(result.warnings).toEqual([]);
    });
    it('uses the Wingdings layer', () => {
        const result = resolveAnswerMarking([
            makeParagraph([symInline('Wingdings', 0xf0a8), textInline(' Alpha')]),
            makeParagraph([symInline('Wingdings', 0xf0fe), textInline(' Beta')]),
        ]);
        expect(result.answerMarking).toBe('wingdings');
        expect(result.correctOptionIndexes).toEqual([1]);
        expect(result.candidates).toEqual([{ kind: 'wingdings', completeness: 'complete', correctOptionIndexes: [1] }]);
        expect(result.warnings).toEqual([]);
    });
    it('uses the bold layer when bold is discriminating', () => {
        const result = resolveAnswerMarking([line('Alpha'), boldLine('Beta'), line('Gamma')]);
        expect(result.answerMarking).toBe('bold');
        expect(result.correctOptionIndexes).toEqual([1]);
        expect(result.candidates).toEqual([{ kind: 'bold', completeness: 'complete', correctOptionIndexes: [1] }]);
        expect(result.warnings).toEqual([]);
    });
    it('uses the ASCII layer', () => {
        const result = resolveAnswerMarking([line('[ ] Alpha'), line('[x] Beta')]);
        expect(result.answerMarking).toBe('ascii');
        expect(result.correctOptionIndexes).toEqual([1]);
        expect(result.candidates).toEqual([{ kind: 'ascii', completeness: 'complete', correctOptionIndexes: [1] }]);
        expect(result.warnings).toEqual([]);
    });
    it('does not apply the bold layer when every option is bold', () => {
        const result = resolveAnswerMarking([boldLine('Alpha'), boldLine('Beta'), boldLine('Gamma')]);
        expect(result.candidates).toEqual([]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['question-without-correct-answer']);
    });
    it('does not apply the bold layer when no option is bold', () => {
        const result = resolveAnswerMarking([line('Alpha'), line('Beta')]);
        expect(result.candidates).toEqual([]);
        expect(result.answerMarking).toBeNull();
    });
    it('reports every correct option when several are ticked', () => {
        const result = resolveAnswerMarking([line('☑ Alpha'), line('☐ Beta'), line('☑ Gamma')]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([0, 2]);
        expect(result.warnings).toEqual([]);
    });
});
describe('resolveAnswerMarking — conflicting evidence fails closed', () => {
    it('uses the answer when two layers agree', () => {
        const result = resolveAnswerMarking([line('☐ [ ] Alpha'), line('☑ [x] Beta')]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([1]);
        expect(result.candidates).toEqual([
            { kind: 'unicode-checkbox', completeness: 'complete', correctOptionIndexes: [1] },
            { kind: 'ascii', completeness: 'complete', correctOptionIndexes: [1] },
        ]);
        expect(result.warnings).toEqual([]);
    });
    it('fails closed when two complete layers disagree', () => {
        const result = resolveAnswerMarking([line('☑ [ ] Alpha'), line('☐ [x] Beta')]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
        expect(result.candidates).toEqual([
            { kind: 'unicode-checkbox', completeness: 'complete', correctOptionIndexes: [0] },
            { kind: 'ascii', completeness: 'complete', correctOptionIndexes: [1] },
        ]);
    });
    it('fails closed when a partial layer disagrees with a complete one', () => {
        const result = resolveAnswerMarking([line('☑ [ ] Alpha'), line('[x] Beta'), line('[ ] Gamma')]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
        expect(result.candidates).toEqual([
            { kind: 'unicode-checkbox', completeness: 'partial', correctOptionIndexes: [0] },
            { kind: 'ascii', completeness: 'complete', correctOptionIndexes: [1] },
        ]);
    });
    it('fails closed when the bold layer disagrees with a checkbox layer', () => {
        const result = resolveAnswerMarking([
            makeParagraph([textInline('☑ Alpha', true)]),
            makeParagraph([textInline('☐ Beta')]),
            makeParagraph([textInline('☑ Gamma')]),
        ]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(result.candidates.map((candidate) => candidate.kind)).toEqual(['unicode-checkbox', 'bold']);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
    });
    it('fails closed when one line carries two disagreeing Unicode markers', () => {
        const result = resolveAnswerMarking([line('☑ ☐ Alpha'), line('☐ Beta')]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
        expect(stripOptionPrefix(line('☑ ☐ Alpha'), '☑ ☐ Alpha')).toBe('Alpha');
    });
    it('fails closed when one line carries two disagreeing ASCII markers', () => {
        const result = resolveAnswerMarking([line('[x] [ ] Alpha'), line('[ ] Beta')]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
        expect(stripOptionPrefix(line('[x] [ ] Alpha'), '[x] [ ] Alpha')).toBe('Alpha');
    });
    it('fails closed when one line carries two disagreeing Wingdings glyphs', () => {
        const contradictory = makeParagraph([
            symInline('Wingdings', 0xf0fe),
            symInline('Wingdings', 0xf0a8),
            textInline(' Alpha'),
        ]);
        expect(scanOptionPrefix(contradictory).markers.wingdings).toEqual({
            checked: true,
            consumedInlineCount: 2,
            ambiguous: true,
        });
        const result = resolveAnswerMarking([
            contradictory,
            makeParagraph([symInline('Wingdings', 0xf0a8), textInline(' Beta')]),
        ]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
    });
    it('does not fail closed when two markers of one layer agree', () => {
        const result = resolveAnswerMarking([line('☑ ✓ Alpha'), line('☐ Beta')]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([0]);
        expect(result.warnings).toEqual([]);
        expect(stripOptionPrefix(line('☑ ✓ Alpha'), '☑ ✓ Alpha')).toBe('Alpha');
    });
    it('names the conflicting layers in the mixed-answer-marking message', () => {
        const result = resolveAnswerMarking([line('☑ [ ] Alpha'), line('☐ [x] Beta')]);
        const mixed = result.warnings.filter((warning) => warning.code === 'mixed-answer-marking')[0];
        expect(mixed.message).toContain('unicode-checkbox');
        expect(mixed.message).toContain('ascii');
    });
});
describe('resolveAnswerMarking — partial and empty marking', () => {
    it('uses a partial-only layer and warns', () => {
        const result = resolveAnswerMarking([line('Alpha'), line('☑ Beta'), line('Gamma')]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([1]);
        expect(result.candidates).toEqual([
            { kind: 'unicode-checkbox', completeness: 'partial', correctOptionIndexes: [1] },
        ]);
        expect(codesOf(result.warnings)).toEqual(['partial-answer-marking']);
    });
    it('warns when the selected layer marks nothing correct', () => {
        const result = resolveAnswerMarking([line('☐ Alpha'), line('☐ Beta'), line('☐ Gamma')]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['question-without-correct-answer']);
    });
    it('warns when no layer applies at all', () => {
        const result = resolveAnswerMarking([line('Alpha'), line('Beta')]);
        expect(result.answerMarking).toBeNull();
        expect(result.candidates).toEqual([]);
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['question-without-correct-answer']);
    });
    it('warns for an empty option list without crashing', () => {
        const result = resolveAnswerMarking([]);
        expect(result.answerMarking).toBeNull();
        expect(result.candidates).toEqual([]);
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['question-without-correct-answer']);
    });
    it('emits both partial and no-correct-answer warnings when a partial layer ticks nothing', () => {
        const result = resolveAnswerMarking([line('☐ Alpha'), line('Beta')]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['partial-answer-marking', 'question-without-correct-answer']);
    });
});
describe('resolveAnswerMarking — adversarial input fails closed', () => {
    it('fails closed when a contradicting marker sits beyond the prefix-token cap', () => {
        const long = line(`☑${' '.repeat(255)}☐ Alpha`);
        const result = resolveAnswerMarking([long, line('☐ Beta')]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
    });
    it('fails closed when a multi-character marker straddles the prefix-token cap', () => {
        const straddling = line(`☑${' '.repeat(253)}[ ] Alpha`);
        const result = resolveAnswerMarking([straddling, line('☐ Beta')]);
        expect(result.answerMarking).toBeNull();
        expect(result.correctOptionIndexes).toEqual([]);
        expect(codesOf(result.warnings)).toEqual(['mixed-answer-marking', 'question-without-correct-answer']);
    });
    it('treats a line with an unreadably long prefix as an option line', () => {
        const scan = scanOptionPrefix(line(`${' '.repeat(300)}☑ Alpha`));
        expect(scan.truncated).toBe(true);
        expect(scan.isOptionLine).toBe(true);
    });
    it('does not fail closed when the cap is reached inside ordinary option text', () => {
        const result = resolveAnswerMarking([line(`☑ ${'A'.repeat(1000)}`), line(`☐ ${'B'.repeat(1000)}`)]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([0]);
    });
    it('does not treat a prototype-key font name as a symbol font', () => {
        const result = resolveAnswerMarking([
            makeParagraph([textInline('☑ ', false, '__proto__'), textInline('Alpha', true)]),
            makeParagraph([textInline('☐ ', false, '__proto__'), textInline('Beta', false)]),
        ]);
        expect(result.answerMarking).toBe('unicode-checkbox');
        expect(result.correctOptionIndexes).toEqual([0]);
    });
    it('does not read a Wingdings glyph index off the prototype chain', () => {
        const scan = scanOptionPrefix(makeParagraph([symInline('Wingdings', 0x41), textInline(' Alpha')]));
        expect(scan.markers.wingdings).toBeUndefined();
    });
});
describe('answer marking is pure', () => {
    it('never mutates the input paragraphs', () => {
        const paragraphs = [line('☑ [x] Alpha'), line('☐ [ ] Beta')];
        const snapshot = JSON.parse(JSON.stringify(paragraphs));
        resolveAnswerMarking(paragraphs);
        scanOptionPrefix(paragraphs[0]);
        stripOptionPrefix(paragraphs[0], paragraphs[0].text);
        expect(JSON.parse(JSON.stringify(paragraphs))).toEqual(snapshot);
    });
});
