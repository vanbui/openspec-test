import type { DocxInline, DocxParagraph } from './extract';
import type { AnswerMarkingCandidate, AnswerMarkingKind, DocxParseWarningCode } from './types';
const UNICODE_CHECKBOX_MARKS: Record<number, boolean> = {
    0x2611: true,
    0x2612: true,
    0x1f5f9: true,
    0x2713: true,
    0x2714: true,
    0x2705: true,
    0x2610: false,
    0x25a1: false,
    0x274f: false,
    0x25cb: false,
    0x25ef: false,
    0x2717: false,
    0x2718: false,
    0x2715: false,
    0x2716: false,
    0x274c: false,
};
const VARIATION_SELECTOR_15 = 0xfe0e;
const VARIATION_SELECTOR_16 = 0xfe0f;
const WINGDINGS_MARKS: Record<string, Record<number, boolean>> = {
    wingdings: {
        0xfe: true,
        0xfd: true,
        0xfc: true,
        0xa8: false,
        0x6f: false,
    },
    'wingdings 2': {
        0x52: true,
        0x50: true,
        0xa3: false,
    },
};
const PRIVATE_USE_START = 0xf000;
const PRIVATE_USE_END = 0xf0ff;
const ASCII_CHECKED_PATTERN = /^\[[xX√vV]\]/;
const ASCII_UNCHECKED_PATTERN = /^\[ \]|^\[\]/;
const ENUMERATOR_PATTERNS: RegExp[] = [
    /^\(\s*(?:[A-Za-z]|\d{1,2})\s*\)/,
    /^(?:[A-Za-z]|\d{1,2})\s*\)/,
    /^(?:[A-Za-z]|\d{1,2})\s*\.(?=$|\s)/,
];
const MAX_PREFIX_TOKENS = 256;
const PATTERN_WINDOW_TOKENS = 16;
export interface OptionPrefixMarkers {
    'unicode-checkbox'?: {
        checked: boolean;
        consumed: string;
        ambiguous?: boolean;
    };
    wingdings?: {
        checked: boolean;
        consumedInlineCount: number;
        ambiguous?: boolean;
    };
    ascii?: {
        checked: boolean;
        consumed: string;
        ambiguous?: boolean;
    };
}
export interface OptionPrefixScan {
    enumerator: string;
    markers: OptionPrefixMarkers;
    isOptionLine: boolean;
    prefixText: string;
    prefixLength: number;
    truncated: boolean;
}
export interface AnswerMarkingWarning {
    code: DocxParseWarningCode;
    message: string;
}
export interface AnswerMarkingResult {
    answerMarking: AnswerMarkingKind | null;
    candidates: AnswerMarkingCandidate[];
    correctOptionIndexes: number[];
    warnings: AnswerMarkingWarning[];
}
interface PrefixToken {
    text: string;
    codePoint: number;
    font: string | null;
    fromSym: boolean;
    opaque: boolean;
}
function opaqueToken(): PrefixToken {
    return { text: '', codePoint: -1, font: null, fromSym: false, opaque: true };
}
function charToken(text: string, codePoint: number, font: string | null, fromSym: boolean): PrefixToken {
    return { text, codePoint, font, fromSym, opaque: false };
}
interface PrefixTokens {
    tokens: PrefixToken[];
    truncated: boolean;
}
function tokensFromInlines(inlines: readonly DocxInline[]): PrefixTokens {
    const tokens: PrefixToken[] = [];
    for (const inline of inlines) {
        if (tokens.length >= MAX_PREFIX_TOKENS) {
            return { tokens, truncated: true };
        }
        if (inline.kind === 'text') {
            for (const character of Array.from(inline.text)) {
                if (tokens.length >= MAX_PREFIX_TOKENS) {
                    return { tokens, truncated: true };
                }
                tokens.push(charToken(character, character.codePointAt(0)!, inline.font, false));
            }
            continue;
        }
        if (inline.kind === 'sym') {
            const character = String.fromCharCode(inline.charCode);
            tokens.push(charToken(character, character.codePointAt(0)!, inline.font, true));
            continue;
        }
        if (inline.kind === 'break') {
            tokens.push(charToken('\n', 0x0a, null, false));
            continue;
        }
        tokens.push(opaqueToken());
        return { tokens, truncated: false };
    }
    return { tokens, truncated: false };
}
function tokensFromText(text: string): PrefixTokens {
    const tokens: PrefixToken[] = [];
    for (const character of Array.from(text)) {
        if (tokens.length >= MAX_PREFIX_TOKENS) {
            return { tokens, truncated: true };
        }
        tokens.push(charToken(character, character.codePointAt(0)!, null, false));
    }
    return { tokens, truncated: false };
}
function normalizeFontName(font: string | null): string {
    if (typeof font !== 'string') {
        return '';
    }
    return font.trim().toLowerCase().replace(/\s+/g, ' ');
}
function symbolFontTable(font: string | null): Record<number, boolean> | undefined {
    const name = normalizeFontName(font);
    return Object.prototype.hasOwnProperty.call(WINGDINGS_MARKS, name) ? WINGDINGS_MARKS[name] : undefined;
}
function isSymbolFont(font: string | null): boolean {
    return symbolFontTable(font) !== undefined;
}
function wingdingsIndex(token: PrefixToken): number | null {
    if (token.codePoint >= PRIVATE_USE_START && token.codePoint <= PRIVATE_USE_END) {
        return token.codePoint - PRIVATE_USE_START;
    }
    if (token.fromSym && token.codePoint >= 0 && token.codePoint <= 0xff) {
        return token.codePoint;
    }
    return null;
}
function wingdingsVerdict(token: PrefixToken): boolean | null {
    const table = symbolFontTable(token.font);
    if (table === undefined) {
        return null;
    }
    const index = wingdingsIndex(token);
    if (index === null) {
        return null;
    }
    const verdict = Object.prototype.hasOwnProperty.call(table, index) ? table[index] : undefined;
    return verdict === undefined ? null : verdict;
}
function unicodeVerdict(token: PrefixToken): boolean | null {
    const verdict = Object.prototype.hasOwnProperty.call(UNICODE_CHECKBOX_MARKS, token.codePoint)
        ? UNICODE_CHECKBOX_MARKS[token.codePoint]
        : undefined;
    return verdict === undefined ? null : verdict;
}
function isWhitespaceToken(token: PrefixToken): boolean {
    return /\s/.test(token.text);
}
function scanTokens(stream: PrefixTokens, isListItem: boolean): OptionPrefixScan {
    const tokens = stream.tokens;
    const markers: OptionPrefixMarkers = {};
    let enumerator = '';
    let index = 0;
    let prefixText = '';
    while (index < tokens.length) {
        const token = tokens[index];
        if (token.opaque) {
            break;
        }
        if (isWhitespaceToken(token)) {
            prefixText += token.text;
            index += 1;
            continue;
        }
        const wingdings = wingdingsVerdict(token);
        if (wingdings !== null) {
            const existing = markers.wingdings;
            if (existing === undefined) {
                markers.wingdings = { checked: wingdings, consumedInlineCount: 1 };
            }
            else {
                existing.consumedInlineCount += 1;
                if (existing.checked !== wingdings) {
                    existing.ambiguous = true;
                }
            }
            prefixText += token.text;
            index += 1;
            continue;
        }
        const unicode = isSymbolFont(token.font) ? null : unicodeVerdict(token);
        if (unicode !== null) {
            let consumed = token.text;
            index += 1;
            while (index < tokens.length &&
                !tokens[index].opaque &&
                (tokens[index].codePoint === VARIATION_SELECTOR_15 || tokens[index].codePoint === VARIATION_SELECTOR_16)) {
                consumed += tokens[index].text;
                index += 1;
            }
            const existing = markers['unicode-checkbox'];
            if (existing === undefined) {
                markers['unicode-checkbox'] = { checked: unicode, consumed };
            }
            else if (existing.checked !== unicode) {
                existing.ambiguous = true;
            }
            prefixText += consumed;
            continue;
        }
        const window = windowFrom(tokens, index);
        const ascii = matchAsciiMarker(window);
        if (ascii !== null) {
            const existing = markers.ascii;
            if (existing === undefined) {
                markers.ascii = { checked: ascii.checked, consumed: ascii.consumed };
            }
            else if (existing.checked !== ascii.checked) {
                existing.ambiguous = true;
            }
            prefixText += ascii.consumed;
            index = advance(tokens, index, ascii.consumed.length);
            continue;
        }
        if (enumerator === '') {
            const matched = matchEnumerator(window);
            if (matched !== null) {
                enumerator = matched;
                prefixText += matched;
                index = advance(tokens, index, matched.length);
                continue;
            }
        }
        break;
    }
    const hasMarker = markers['unicode-checkbox'] !== undefined || markers.wingdings !== undefined || markers.ascii !== undefined;
    const truncated = stream.truncated && index > tokens.length - PATTERN_WINDOW_TOKENS;
    return {
        enumerator,
        markers,
        isOptionLine: enumerator !== '' || hasMarker || truncated || isListItem === true,
        prefixText,
        prefixLength: prefixText.length,
        truncated,
    };
}
function windowFrom(tokens: readonly PrefixToken[], start: number): string {
    let window = '';
    const end = Math.min(tokens.length, start + PATTERN_WINDOW_TOKENS);
    for (let i = start; i < end; i++) {
        if (tokens[i].opaque) {
            break;
        }
        window += tokens[i].text;
    }
    return window;
}
function advance(tokens: readonly PrefixToken[], start: number, length: number): number {
    let index = start;
    let consumed = 0;
    while (index < tokens.length && consumed < length) {
        consumed += tokens[index].text.length;
        index += 1;
    }
    return index;
}
function matchAsciiMarker(window: string): {
    checked: boolean;
    consumed: string;
} | null {
    const checked = ASCII_CHECKED_PATTERN.exec(window);
    if (checked !== null) {
        return { checked: true, consumed: checked[0] };
    }
    const unchecked = ASCII_UNCHECKED_PATTERN.exec(window);
    if (unchecked !== null) {
        return { checked: false, consumed: unchecked[0] };
    }
    return null;
}
function matchEnumerator(window: string): string | null {
    for (const pattern of ENUMERATOR_PATTERNS) {
        const match = pattern.exec(window);
        if (match !== null) {
            return match[0];
        }
    }
    return null;
}
export function scanOptionPrefix(paragraph: DocxParagraph): OptionPrefixScan {
    if (paragraph === null || paragraph === undefined) {
        return { enumerator: '', markers: {}, isOptionLine: false, prefixText: '', prefixLength: 0, truncated: false };
    }
    const inlines = Array.isArray(paragraph.inlines) ? paragraph.inlines : [];
    return scanTokens(tokensFromInlines(inlines), paragraph.isListItem === true);
}
export function stripOptionPrefix(paragraph: DocxParagraph, text: string): string {
    if (typeof text !== 'string' || text.length === 0) {
        return '';
    }
    const scan = scanOptionPrefix(paragraph);
    if (scan.prefixLength > 0 && text.slice(0, scan.prefixLength) === scan.prefixText) {
        return text.slice(scan.prefixLength);
    }
    if (scan.prefixLength === 0 && !scan.isOptionLine) {
        return text;
    }
    const fallback = scanTokens(tokensFromText(text), paragraph.isListItem === true);
    return text.slice(fallback.prefixLength);
}
const MARKER_LAYERS: ('unicode-checkbox' | 'wingdings' | 'ascii')[] = ['unicode-checkbox', 'wingdings', 'ascii'];
function markerCandidate(kind: 'unicode-checkbox' | 'wingdings' | 'ascii', scans: readonly OptionPrefixScan[]): AnswerMarkingCandidate | null {
    const correctOptionIndexes: number[] = [];
    let marked = 0;
    for (let index = 0; index < scans.length; index++) {
        const marker = scans[index].markers[kind];
        if (marker === undefined) {
            continue;
        }
        marked += 1;
        if (marker.checked) {
            correctOptionIndexes.push(index);
        }
    }
    if (marked === 0) {
        return null;
    }
    return {
        kind,
        completeness: marked === scans.length ? 'complete' : 'partial',
        correctOptionIndexes,
    };
}
function boldCandidate(optionParagraphs: readonly DocxParagraph[]): AnswerMarkingCandidate | null {
    const correctOptionIndexes: number[] = [];
    for (let index = 0; index < optionParagraphs.length; index++) {
        if (optionParagraphs[index].allBold === true) {
            correctOptionIndexes.push(index);
        }
    }
    if (correctOptionIndexes.length === 0 || correctOptionIndexes.length === optionParagraphs.length) {
        return null;
    }
    return { kind: 'bold', completeness: 'complete', correctOptionIndexes };
}
function buildCandidates(optionParagraphs: readonly DocxParagraph[], scans: readonly OptionPrefixScan[]): AnswerMarkingCandidate[] {
    const candidates: AnswerMarkingCandidate[] = [];
    const unicode = markerCandidate(MARKER_LAYERS[0], scans);
    if (unicode !== null) {
        candidates.push(unicode);
    }
    const wingdings = markerCandidate(MARKER_LAYERS[1], scans);
    if (wingdings !== null) {
        candidates.push(wingdings);
    }
    const bold = boldCandidate(optionParagraphs);
    if (bold !== null) {
        candidates.push(bold);
    }
    const ascii = markerCandidate(MARKER_LAYERS[2], scans);
    if (ascii !== null) {
        candidates.push(ascii);
    }
    return candidates;
}
function ambiguousLayers(scans: readonly OptionPrefixScan[]): string[] {
    const kinds: string[] = [];
    for (const kind of MARKER_LAYERS) {
        for (const scan of scans) {
            const marker = scan.markers[kind];
            if (marker !== undefined && marker.ambiguous === true) {
                kinds.push(kind);
                break;
            }
        }
    }
    return kinds;
}
function sameIndexes(left: readonly number[], right: readonly number[]): boolean {
    if (left.length !== right.length) {
        return false;
    }
    for (let i = 0; i < left.length; i++) {
        if (left[i] !== right[i]) {
            return false;
        }
    }
    return true;
}
export function resolveAnswerMarking(optionParagraphs: readonly DocxParagraph[]): AnswerMarkingResult {
    const paragraphs = Array.isArray(optionParagraphs) ? optionParagraphs : [];
    const scans = paragraphs.map((paragraph) => scanOptionPrefix(paragraph));
    const candidates = buildCandidates(paragraphs, scans);
    if (scans.some((scan) => scan.truncated)) {
        return {
            answerMarking: null,
            candidates,
            correctOptionIndexes: [],
            warnings: [
                {
                    code: 'mixed-answer-marking',
                    message: 'An option line begins with more marker and spacing characters than the parser will examine, so its answer marking could not be read in full and no option is marked correct.',
                },
                {
                    code: 'question-without-correct-answer',
                    message: 'No option is marked correct because an option line’s answer marking is too long to read.',
                },
            ],
        };
    }
    if (candidates.length === 0) {
        return {
            answerMarking: null,
            candidates,
            correctOptionIndexes: [],
            warnings: [
                {
                    code: 'question-without-correct-answer',
                    message: 'No answer marking was found on any option, so no option is marked correct.',
                },
            ],
        };
    }
    const ambiguous = ambiguousLayers(scans);
    if (ambiguous.length > 0) {
        return {
            answerMarking: null,
            candidates,
            correctOptionIndexes: [],
            warnings: [
                {
                    code: 'mixed-answer-marking',
                    message: `An option carries contradictory ${ambiguous.join(', ')} markers, so no option is marked correct — a human must choose.`,
                },
                {
                    code: 'question-without-correct-answer',
                    message: 'No option is marked correct because an option carries contradictory answer markers.',
                },
            ],
        };
    }
    const conflicting = candidates.filter((candidate) => !sameIndexes(candidate.correctOptionIndexes, candidates[0].correctOptionIndexes));
    if (conflicting.length > 0) {
        const kinds = candidates.map((candidate) => candidate.kind).join(', ');
        return {
            answerMarking: null,
            candidates,
            correctOptionIndexes: [],
            warnings: [
                {
                    code: 'mixed-answer-marking',
                    message: `The answer marking conventions disagree (${kinds}), so no option is marked correct — a human must choose.`,
                },
                {
                    code: 'question-without-correct-answer',
                    message: 'No option is marked correct because the answer marking conventions conflict.',
                },
            ],
        };
    }
    const selected = candidates[0];
    const warnings: AnswerMarkingWarning[] = [];
    if (selected.completeness === 'partial') {
        warnings.push({
            code: 'partial-answer-marking',
            message: `Only some options carry a ${selected.kind} answer marker; the marked options were used.`,
        });
    }
    if (selected.correctOptionIndexes.length === 0) {
        warnings.push({
            code: 'question-without-correct-answer',
            message: `The ${selected.kind} answer marking marks no option as correct.`,
        });
    }
    return {
        answerMarking: selected.kind,
        candidates,
        correctOptionIndexes: selected.correctOptionIndexes.slice(),
        warnings,
    };
}
